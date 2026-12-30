import type { TripMember } from "@/generated/prisma/client";
import { expensePatch, expenseSchema, transferSchema, withinTripLimit, totalLimitMessage } from "@/lib/validation/collab";
import { dbDate } from "@/lib/validation/trip";
import { canSettle } from "@/lib/split-cost";
import { AuthError } from "../auth/guards";
import type { Tx } from "../auth/session";
import { requireVersion } from "./version";
import { tripDetail } from "./trips";

// writeTrip giữ khóa chuyến cho đến khi cả kiểm tra và ghi hoàn tất.
async function checkTotal(tx: Tx, tripId: string, amount: number, excludeId?: string) {
  const { _sum } = await tx.expense.aggregate({
    where: { tripId, ...(excludeId && { id: { not: excludeId } }) }, _sum: { amount: true },
  });
  if (!withinTripLimit(_sum.amount ?? 0, amount)) throw new AuthError(400, totalLimitMessage);
}

async function validateMembers(tx: Tx, tripId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  const count = await tx.tripMember.count({ where: { tripId, id: { in: unique } } });
  if (count !== unique.length) throw new AuthError(400, "Chỉ chọn thành viên đã tham gia chuyến đi này.");
}

export async function expense(tx: Tx, actor: TripMember, method: string, input: unknown, id?: string) {
  const { tripId, userId } = actor;
  if (id) {
    const where = { tripId, id };
    if (method === "DELETE") return tx.expense.delete({ where, select: { id: true } });
    const { expectedVersion, participantMemberIds, date, ...patch } = expensePatch.parse(input);
    const match = { ...where, version: expectedVersion };
    const current = requireVersion(await tx.expense.findUnique({ where: match, select: { amount: true } }));
    if (patch.amount !== undefined && patch.amount > current.amount) await checkTotal(tx, tripId, patch.amount, id);
    const ids = [...(participantMemberIds ?? [])];
    if (patch.payerMemberId) ids.push(patch.payerMemberId);
    if (ids.length) await validateMembers(tx, tripId, ids);
    const [updated] = await tx.expense.updateManyAndReturn({
      where: match, data: { ...patch, date: date ? dbDate(date) : undefined, version: { increment: 1 } },
      select: { id: true, version: true },
    });
    requireVersion(updated);
    if (participantMemberIds) {
      await tx.expenseParticipant.deleteMany({ where: { tripId, expenseId: id } });
      await tx.expenseParticipant.createMany({ data: participantMemberIds.map(memberId => ({ tripId, expenseId: id, memberId })) });
    }
    return updated;
  }
  const { participantMemberIds, date, ...data } = expenseSchema.parse(input);
  await validateMembers(tx, tripId, [data.payerMemberId, ...participantMemberIds]);
  await checkTotal(tx, tripId, data.amount);
  const row = await tx.expense.create({
    data: { ...data, tripId, date: dbDate(date), createdByUserId: userId }, select: { id: true, version: true },
  });
  await tx.expenseParticipant.createMany({ data: participantMemberIds.map(memberId => ({ tripId, expenseId: row.id, memberId })) });
  return row;
}

export async function settlement(tx: Tx, actor: TripMember, input: unknown, id?: string) {
  const { tripId, userId } = actor;
  if (id) return tx.settlementRecord.delete({ where: { id, tripId }, select: { id: true } });
  const transfer = transferSchema.parse(input);
  const { fromMemberId, toMemberId, amount } = transfer;
  await validateMembers(tx, tripId, [fromMemberId, toMemberId]);
  const state = await tripDetail(actor, tx);
  if (!canSettle(state, { from_member_id: fromMemberId, to_member_id: toMemberId, amount }, true)) {
    throw new AuthError(409, "Giao dịch đã được thanh toán hoặc không khớp công nợ hiện tại.");
  }
  return tx.settlementRecord.create({
    data: { tripId, ...transfer, settledByUserId: userId }, select: { id: true },
  });
}
