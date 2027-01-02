import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "../db";
import { secureCookie } from "../env";
import { tokenHash } from "./crypto";
import { signToken, verifyToken } from "./jwt";
import { AuthError, checkExpectedUser } from "./guards";

export type Tx = Prisma.TransactionClient;
export type Metadata = { ipAddress: string; userAgent: string | null };

// Tuần tự hóa thao tác cấp/thu hồi của cùng tài khoản giữa các tiến trình.
export async function lockUser(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
}

export async function issue(tx: Tx, userId: string, meta: Metadata, familyId: string = randomUUID()) {
  const [access, refresh] = await Promise.all([
    signToken("access", userId, familyId), signToken("refresh", userId, familyId),
  ]);
  const row = await tx.refreshToken.create({
    data: { userId, familyId, ...meta, tokenHash: tokenHash(refresh.token), expiresAt: refresh.expiresAt },
    select: { id: true },
  });
  return { access, refresh, id: row.id };
}

// Trang chủ chỉ cần biết có thể thử khôi phục, không nhận token hay thông tin tài khoản.
export const refreshHint = "tp_refresh_hint";

export function setRefreshHint(jar: Awaited<ReturnType<typeof cookies>>, maxAge: number) {
  jar.set(refreshHint, maxAge ? "1" : "", {
    httpOnly: true, secure: secureCookie(), sameSite: "lax", path: "/", maxAge,
  });
}

export async function setSession(pair?: Awaited<ReturnType<typeof issue>>) {
  const jar = await cookies();
  const options = { httpOnly: true, secure: secureCookie(), sameSite: "lax" } as const;
  jar.set("tp_access_token", pair?.access.token ?? "", { ...options, path: "/", maxAge: pair?.access.ttl ?? 0 });
  jar.set("tp_refresh_token", pair?.refresh.token ?? "", { ...options, path: "/api/auth", maxAge: pair?.refresh.ttl ?? 0 });
  setRefreshHint(jar, pair?.refresh.ttl ?? 0);
}

export async function rotate(meta: Metadata, expected?: string | null) {
  const raw = (await cookies()).get("tp_refresh_token")?.value;
  const claims = raw && await verifyToken("refresh", raw);
  if (claims) checkExpectedUser(claims.userId, expected);
  const pair = claims && await getDb().$transaction(async tx => {
    const { userId, familyId } = claims;
    await lockUser(tx, userId);
    const current = await tx.refreshToken.findFirst({
      where: { familyId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!current || current.tokenHash !== tokenHash(raw) || current.replacedByTokenId) {
      await tx.refreshToken.updateMany({ where: { userId, familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      return null; // Phải commit thu hồi trước khi trả 401.
    }
    const next = await issue(tx, userId, meta, familyId);
    await tx.refreshToken.update({
      where: { id: current.id }, data: { revokedAt: new Date(), replacedByTokenId: next.id },
    });
    return next;
  });
  if (!pair) {
    await setSession();
    throw new AuthError(401, "Phiên đăng nhập đã hết hạn.");
  }
  await setSession(pair);
}

export async function logout() {
  try {
    const jar = await cookies();
    const refresh = jar.get("tp_refresh_token")?.value;
    const access = jar.get("tp_access_token")?.value;
    const claims = (refresh && await verifyToken("refresh", refresh)) || (access && await verifyToken("access", access));
    if (claims) await getDb().$transaction(async tx => {
      await lockUser(tx, claims.userId);
      await tx.refreshToken.updateMany({ where: { ...claims, revokedAt: null }, data: { revokedAt: new Date() } });
    });
  } finally { await setSession(); }
}
