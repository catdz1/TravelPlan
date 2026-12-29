import { createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { SignJWT, jwtVerify } from "jose";
import { authNext } from "@/lib/page-access";
import { getDb } from "../db";
import { appOrigin, authEnv, secureCookie } from "../env";
import { randomToken } from "../auth/crypto";
import { metadata } from "../auth/http";
import { issue, lockUser, setSession, type Metadata } from "../auth/session";

type Provider = "GOOGLE" | "FACEBOOK";
function config(provider: Provider) {
  const google = provider === "GOOGLE";
  const clientId = process.env[provider + "_CLIENT_ID"];
  const clientSecret = process.env[provider + "_CLIENT_SECRET"];
  if (!clientId || !clientSecret) return null;
  return {
    clientId, clientSecret,
    redirect: process.env[provider + "_REDIRECT_URI"] || appOrigin() + "/api/auth/" + provider.toLowerCase() + "/callback",
    authorize: google ? "https://accounts.google.com/o/oauth2/v2/auth" : "https://www.facebook.com/v25.0/dialog/oauth",
    token: google ? "https://oauth2.googleapis.com/token" : "https://graph.facebook.com/v25.0/oauth/access_token",
    profile: google ? "https://openidconnect.googleapis.com/v1/userinfo" :
      "https://graph.facebook.com/v25.0/me?fields=id,name,email,picture.type(large)",
  };
}

export const providers = () => (["GOOGLE", "FACEBOOK"] as const).filter(p => config(p));

const profileSchema = z.object({
  id: z.string().min(1).max(255), name: z.string().trim().min(1).max(100),
  email: z.email().toLowerCase().nullish(), verified: z.boolean(),
  avatar: z.url({ protocol: /^https$/ }).optional(),
});

export async function exchange(provider: Provider, code: string, verifier: string) {
  const cfg = config(provider)!;
  const google = provider === "GOOGLE";
  const body = new URLSearchParams({
    client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: cfg.redirect,
    code, grant_type: "authorization_code",
  });
  if (google) body.set("code_verifier", verifier);
  const options = { cache: "no-store", redirect: "error" } as const;
  const response = await fetch(cfg.token, { ...options, method: "POST", body, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Không đổi được mã OAuth.");
  const { access_token } = z.object({ access_token: z.string().min(1) }).parse(await response.json());
  const profile = await fetch(cfg.profile, {
    ...options, headers: { Authorization: "Bearer " + access_token }, signal: AbortSignal.timeout(10000),
  });
  if (!profile.ok) throw new Error("Không đọc được hồ sơ.");
  const data = await profile.json();
  return profileSchema.parse({
    id: google ? data.sub : data.id, name: data.name, email: data.email,
    verified: google && !!data.email && data.email_verified === true,
    avatar: google ? data.picture : data.picture?.data?.url,
  });
}

async function signIn(provider: Provider, profile: z.infer<typeof profileSchema>, meta: Metadata) {
  const identity = { provider, providerAccountId: profile.id };
  return getDb().$transaction(async tx => {
    const account = await tx.oAuthAccount.findUnique({
      where: { provider_providerAccountId: identity }, select: { userId: true },
    });
    if (account) await lockUser(tx, account.userId);
    const select = { id: true, email: true };
    const user = account
      ? await tx.user.findUniqueOrThrow({ where: { id: account.userId }, select })
      : await tx.user.create({
          data: {
            name: profile.name, email: profile.email, avatarUrl: profile.avatar ?? "",
            emailVerifiedAt: profile.verified ? new Date() : null,
            accounts: { create: { ...identity, providerEmail: profile.email, emailVerified: profile.verified } },
          }, select,
        }); // Email trùng vi phạm UNIQUE. Tuyệt đối không ghép tài khoản qua email.
    return { pair: await issue(tx, user.id, meta), needsEmail: !user.email };
  });
}

function redirect(url: string | URL) {
  return NextResponse.redirect(new URL(url, appOrigin()), {
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
}

export function oauth(provider: Provider, callback = false) {
  return async function handler(request: Request) {
    const jar = await cookies();
    const params = new URL(request.url).searchParams;
    const name = provider.toLowerCase();
    // Chỉ tin nguồn mở từ trạng thái đã ký khi xử lý callback.
    let modal = !callback && params.get("source") === "modal";
    let next = callback ? "/workspace" : authNext(params.get("next"));
    const fail = (error: string) => {
      const query = new URLSearchParams({ error, provider: name });
      if (!modal) return redirect("/login?" + query);
      // Không đưa liên kết riêng tư hoặc tham số xác thực lên trang công khai.
      const destination = new URL(next, appOrigin());
      if (next !== "/workspace" && !destination.pathname.startsWith("/s/") &&
        !destination.hash && ![...destination.searchParams.keys()].some(k => /code|state|token|secret|password|next/i.test(k))) {
        query.set("next", next);
      }
      return redirect("/?auth=login&" + query);
    };
    const key = "tp_oauth_" + name;
    const options = { httpOnly: true, secure: secureCookie(), sameSite: "lax", path: "/api/auth/" + name } as const;
    const saved = jar.get(key)?.value;
    if (callback) jar.set(key, "", { ...options, maxAge: 0 });
    const cfg = config(provider);
    try {
      const audience = "oauth-" + name;
      const secret = authEnv().access.key;
      if (!callback) {
        if (!cfg) return fail("oauth_not_configured");
        const state = randomToken();
        const verifier = randomToken();
        const signed = await new SignJWT({ state, verifier, next, modal }).setAudience(audience)
          .setProtectedHeader({ alg: "HS256" }).setExpirationTime("10m").sign(secret);
        jar.set(key, signed, { ...options, maxAge: 600 });
        const url = new URL(cfg.authorize);
        url.search = new URLSearchParams({
          state, client_id: cfg.clientId, redirect_uri: cfg.redirect, response_type: "code",
          scope: provider === "GOOGLE" ? "openid email profile" : "public_profile,email",
        }).toString();
        if (provider === "GOOGLE") {
          url.searchParams.set("code_challenge_method", "S256");
          url.searchParams.set("code_challenge", createHash("sha256").update(verifier).digest("base64url"));
        }
        return redirect(url);
      }
      const state = params.get("state");
      if (!saved) return fail("oauth_state");
      const result = await jwtVerify(saved, secret, { audience, algorithms: ["HS256"] }).catch(() => null);
      const savedData = z.object({ state: z.string().regex(/^[a-f0-9]{64}$/), verifier: z.string(), next: z.string(), modal: z.boolean().optional() })
        .safeParse(result?.payload);
      if (!savedData.success) return fail("oauth_state");
      modal = savedData.data.modal === true;
      if (!state || !/^[a-f0-9]{64}$/.test(state) ||
        !timingSafeEqual(Buffer.from(state), Buffer.from(savedData.data.state))) return fail("oauth_state");
      next = authNext(savedData.data.next);
      if (!cfg) return fail("oauth_not_configured");
      if (params.has("error")) return fail("oauth_cancelled");
      const code = z.string().min(1).max(4096).parse(params.get("code"));
      const profile = await exchange(provider, code, savedData.data.verifier);
      const session = await signIn(provider, profile, metadata(request));
      await setSession(session.pair);
      return redirect(session.needsEmail ? "/complete-profile?next=" + encodeURIComponent(next) : next);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") return fail("email_exists");
      return fail("oauth_failed");
    }
  };
}
