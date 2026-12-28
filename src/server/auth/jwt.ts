import { SignJWT, jwtVerify } from "jose";
import { randomUUID } from "node:crypto";
import { authEnv } from "../env";

type Kind = "access" | "refresh";
const audience = "travelplan-web";
const issuer = "travelplan";

export async function signToken(type: Kind, userId: string, familyId: string) {
  const { key, ttl } = authEnv()[type];
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const token = await new SignJWT({ type, familyId })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" }).setSubject(userId)
    .setJti(randomUUID()).setIssuedAt().setIssuer(issuer).setAudience(audience)
    .setExpirationTime(exp).sign(key);
  return { token, expiresAt: new Date(exp * 1000), ttl };
}

export async function verifyToken(type: Kind, token: string) {
  const { key } = authEnv()[type];
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"], issuer, audience, requiredClaims: ["exp", "sub", "iat", "jti"],
    });
    if (payload.type !== type || !payload.sub || typeof payload.familyId !== "string") return null;
    return { userId: payload.sub, familyId: payload.familyId };
  } catch { return null; }
}
