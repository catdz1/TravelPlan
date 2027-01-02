import { MAX_TRIP_MEMBERS, memberLimitMessage } from "@/lib/validation/limits";
import type { TripMember } from "@/generated/prisma/client";
import { acceptSchema, invitationSchema, pendingInvite, roleSchema } from "@/lib/validation/collab";
import { getDb } from "../db";
import { appOrigin } from "../env";
import { randomToken, tokenHash } from "../auth/crypto";
import { AuthError, requireAuth } from "../auth/guards";
import type { Tx } from "../auth/session";
import { missing } from "./catalog";
import { writeTrip } from "./trips";
import { rememberTrip } from "./workspace";

const fields = { id: true, tripId: true, role: true, status: true, expiresAt: true, createdAt: true } as const;
const active = (now: Date) => ({ status: "PENDING" as const, expiresAt: { gt: now } });
const invalid = () => new AuthError(409, "Lời mời đã được xử lý, bị thu hồi hoặc hết hạn.");

async function checkMemberLimit(tx: Tx, tripId: string) {
  if (await tx.tripMember.count({ where: { tripId } }) >= MAX_TRIP_MEMBERS)
    throw new AuthError(400, memberLimitMessage);
}

export async function manageInvites(actor: TripMember, method: string, input: unknown, invitationId?: string) {
  const { tripId, userId } = actor;
  if (method === "GET") {
    const rows = await getDb().tripInvitation.findMany({
      where: { tripId, trip: { members: { some: { userId, role: "OWNER" } } } },
      select: { ...fields, email: true }, orderBy: { createdAt: "desc" },
    });
    return rows.map(i => ({ ...i, status: i.status === "PENDING" && !pendingInvite(i) ? "EXPIRED" : i.status }));
  }
  if (invitationId) return writeTrip(actor, async tx => {
    const result = await tx.tripInvitation.updateMany({
      where: { tripId, id: invitationId, ...active(new Date()) }, data: { status: "REVOKED" },
    });
    if (!result.count) throw invalid();
    return { ok: true };
  });
  const { email, role } = invitationSchema.parse(input);
  const token = randomToken();
  const result = await writeTrip(actor, async tx => {
    const now = new Date();
    const address = { equals: email, mode: "insensitive" as const };
    if (await tx.tripMember.count({ where: { tripId, user: { email: address } } })) {
      throw new AuthError(409, "Người này đã tham gia chuyến đi.");
    }
    if (await tx.tripInvitation.count({ where: { tripId, email: address, ...active(now) } })) {
      throw new AuthError(409, "Email này đã có lời mời còn hạn. Hãy thu hồi lời mời cũ trước khi mời lại.");
    }
    await checkMemberLimit(tx, tripId);
    return tx.tripInvitation.create({
      data: { tripId, email, role, invitedByUserId: userId, tokenHash: tokenHash(token),
        expiresAt: new Date(now.getTime() + 7 * 86400000) },
      select: { ...fields, email: true },
    });
  });
  if (process.env.NODE_ENV !== "production") {
    console.info("Lời mời TravelPlan:", appOrigin() + "/invitations?token=" + token);
  }
  return result;
}

export async function inbox(user: Awaited<ReturnType<typeof requireAuth>>, action: "inbox" | "accept" | "decline", input: unknown, invitationId?: string) {
  if (!user.email || !user.emailVerifiedAt) throw new AuthError(403, "Vui lòng xác minh email trước khi xử lý lời mời.");
  const email = user.email.toLowerCase();
  const db = getDb();
  if (action === "inbox") return db.tripInvitation.findMany({
    where: { email: { equals: email, mode: "insensitive" }, ...active(new Date()), role: { not: "OWNER" } },
    select: { ...fields, trip: { select: { title: true } }, inviter: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const where = invitationId ? { id: invitationId } : { tokenHash: tokenHash(acceptSchema.parse(input).token) };
  return db.$transaction(async tx => {
    const invite = await tx.tripInvitation.findUnique({ where, select: { ...fields, email: true } });
    if (!invite) throw new AuthError(404, "Không tìm thấy lời mời hoặc liên kết không hợp lệ.");
    if (email !== invite.email.toLowerCase()) throw new AuthError(403, "Lời mời này dành cho một địa chỉ email khác.");
    const { tripId, role } = invite;
    if (role === "OWNER") throw new AuthError(403, "Không thể cấp quyền chủ chuyến qua lời mời.");
    await tx.$queryRaw`SELECT id FROM trips WHERE id = ${tripId} FOR UPDATE`;
    const now = new Date();
    if (!pendingInvite(invite, now)) throw invalid();
    const result = await tx.tripInvitation.updateMany({
      where: { id: invite.id, tripId, ...active(now), role, email: invite.email },
      data: action === "accept" ? { status: "ACCEPTED", acceptedAt: now, acceptedByUserId: user.id } : { status: "REVOKED" },
    });
    if (result.count !== 1) throw invalid();
    if (action === "accept") {
      await checkMemberLimit(tx, tripId);
      await tx.tripMember.create({ data: { tripId, role, userId: user.id } });
      await rememberTrip(tx, user.id, tripId);
    }
    return { tripId };
  });
}

export async function manageMember(tx: Tx, actor: TripMember, method: string, input: unknown, id: string) {
  const where = { id, tripId: actor.tripId };
  const member = await tx.tripMember.findUnique({ where });
  if (!member) throw missing();
  if (member.role === "OWNER") throw new AuthError(403, "Không thể xóa hoặc thay đổi quyền chủ chuyến.");
  if (actor.role !== "OWNER" && (actor.id !== id || method !== "DELETE")) {
    throw new AuthError(403, "Bạn chỉ có thể tự rời chuyến đi.");
  }
  if (method === "PATCH") return tx.tripMember.update({ where, data: roleSchema.parse(input), select: { id: true, role: true } });
  try {
    await tx.tripMember.delete({ where });
    await tx.user.updateMany({
      where: { id: member.userId, lastTripId: actor.tripId }, data: { lastTripId: null },
    });
    return { ok: true };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2003") {
      throw new AuthError(409, "Không thể xóa thành viên đang có khoản chi hoặc công nợ trong chuyến đi.");
    }
    throw error;
  }
}
