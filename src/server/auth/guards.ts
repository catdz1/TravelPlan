import { cookies } from "next/headers";
import type { MemberRole } from "@/generated/prisma/client";
import { getDb } from "../db";
import { verifyToken } from "./jwt";
import { accountMismatchCode, accountMismatchMessage } from "@/lib/session-identity";
import { idSchema } from "@/lib/validation/trip";

export class AuthError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

export function checkExpectedUser(userId: string, expected?: string | null) {
  if (expected != null && (!idSchema.safeParse(expected).success || expected !== userId))
    throw new AuthError(409, accountMismatchMessage, accountMismatchCode);
}

export const safeUser = {
  id: true, name: true, email: true, emailVerifiedAt: true, avatarUrl: true, systemRole: true,
} as const;

export async function getCurrentUser() {
  return userForAccessToken((await cookies()).get("tp_access_token")?.value);
}

export async function userForAccessToken(token?: string) {
  if (!token) return null;
  const claims = await verifyToken("access", token);
  if (!claims) return null;
  // Đăng xuất, phát hiện dùng lại và đặt lại mật khẩu có hiệu lực ngay với access token cũ.
  return getDb().user.findFirst({
    where: { id: claims.userId, refreshTokens: { some: {
      familyId: claims.familyId, revokedAt: null, expiresAt: { gt: new Date() },
    } } },
    select: { ...safeUser, lastTripId: true },
  });
}

export async function requireAuth(expected?: string | null) {
  const user = await getCurrentUser();
  if (!user) throw new AuthError(401, "Vui lòng đăng nhập lại.");
  checkExpectedUser(user.id, expected);
  return user;
}

export async function requireTripRole(tripId: string, allowedRoles: readonly MemberRole[], expected?: string | null) {
  const user = await requireAuth(expected);
  const member = await getDb().tripMember.findUnique({
    where: { tripId_userId: { tripId, userId: user.id } },
  });
  if (!user.emailVerifiedAt || !member || !allowedRoles.includes(member.role)) {
    throw new AuthError(403, "Bạn không có quyền thực hiện thao tác này.");
  }
  return { user, member };
}
