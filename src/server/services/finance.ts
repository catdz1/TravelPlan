import type { TripMember } from "@/generated/prisma/client";
import { expensePatch, expenseSchema, transferSchema } from "@/lib/validation/collab";
import { dbDate } from "@/lib/validation/trip";
import { canSettle } from "@/lib/split-cost";
import { AuthError } from "../auth/guards";
import type { Tx } from "../auth/session";
import { missing } from "./catalog";
import { tripDetail } from "./trips";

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
    if (!await tx.expense.count({ where })) throw missing();
    const { participantMemberIds, date, ...patch } = expensePatch.parse(input);
    const ids = [...(participantMemberIds ?? [])];
    if (patch.payerMemberId) ids.push(patch.payerMemberId);
    if (ids.length) await validateMembers(tx, tripId, ids);
    await tx.expense.update({ where, data: { ...patch, date: date ? dbDate(date) : undefined } });
    if (participantMemberIds) {
      await tx.expenseParticipant.deleteMany({ where: { tripId, expenseId: id } });
      await tx.expenseParticipant.createMany({ data: participantMemberIds.map(memberId => ({ tripId, expenseId: id, memberId })) });
    }
    return { id };
  }
  const { participantMemberIds, date, ...data } = expenseSchema.parse(input);
  await validateMembers(tx, tripId, [data.payerMemberId, ...participantMemberIds]);
  const row = await tx.expense.create({
    data: { ...data, tripId, date: dbDate(date), createdByUserId: userId }, select: { id: true },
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
