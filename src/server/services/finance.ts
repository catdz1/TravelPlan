import { canonicalSettlementKey } from "@/lib/settlement-request";
import { canonicalExpenseKey } from "@/lib/expense-request";
import { createHash } from "node:crypto";
import type { TripMember } from "@/generated/prisma/client";
import { getDb } from "../db";
import { expenseRequestIds, expensePatch, createExpense, transferSchema, withinTripLimit, totalLimitMessage } from "@/lib/validation/collab";
import { dbDate, deleteVersion } from "@/lib/validation/trip";
import { canSettle } from "@/lib/split-cost";
import { AuthError } from "../auth/guards";
import type { Tx } from "../auth/session";
import { requireVersion } from "./version";
import { settlementState } from "./trips";

export async function expenseRequests({ userId, tripId }: TripMember, params: URLSearchParams) {
  const ids = expenseRequestIds.parse(params.getAll("ids").length === 1 ? params.get("ids") : null);
  const rows = await getDb().expenseRequest.findMany({
    where: { userId, tripId, requestId: { in: ids } },
    select: { requestId: true, status: true, expenseId: true, expense: { select: { version: true } } },
  });
  const byId = new Map(rows.map(row => [row.requestId, row]));
  return ids.map(requestId => {
    const row = byId.get(requestId);
    return {
      requestId, status: row?.status ?? "UNKNOWN" as const,
      expenseId: row?.expenseId ?? null, expenseVersion: row?.expense?.version ?? null,
      deleted: row?.status === "CREATED" && !row.expense,
    };
  });
}

export function expenseId(userId: string, tripId: string, requestId: string) {
  return createHash("sha256").update(JSON.stringify([userId, tripId, requestId])).digest("hex");
}

export class FinanceConflict extends Error {
  constructor(public code: "REQUEST_SUPERSEDED" | "IDEMPOTENCY_CONFLICT" | "EXPENSE_DELETED" | "SETTLEMENT_DELETED" | "PREVIOUS_REQUEST_COMMITTED",
    message: string, public details?: { expenseId: string | null; expenseVersion: number | null; deleted: boolean }) {
    super(message);
  }
}

export function payloadHash(body: Parameters<typeof canonicalExpenseKey>[0]) {
  return createHash("sha256").update(canonicalExpenseKey(body)).digest("hex");
}

// Luôn chạy dưới khóa chuyến. Không suy ra nội dung POST ban đầu từ khoản chi đã sửa.
async function checkRequests(tx: Tx, userId: string, tripId: string, requestId: string, hash: string, previous: string[]) {
  const ids = [requestId, ...previous];
  const rows = await tx.expenseRequest.findMany({
    where: { userId, tripId, requestId: { in: ids } },
    include: { expense: { select: { id: true, version: true } } },
  });
  const ledger = new Map(rows.map(row => [row.requestId, row]));
  const current = ledger.get(requestId);
  if (current) {
    if (current.status === "SUPERSEDED")
      throw new FinanceConflict("REQUEST_SUPERSEDED", "Yêu cầu này đã được thay thế. Hãy tải lại ngân sách.");
    if (current.payloadHash !== hash)
      throw new FinanceConflict("IDEMPOTENCY_CONFLICT", "Mã yêu cầu đã dùng cho nội dung khác. Vui lòng tải lại.");
    if (!current.expense)
      throw new FinanceConflict("EXPENSE_DELETED", "Khoản chi đã được tạo rồi bị xóa. Vui lòng tải lại.");
    return current.expense;
  }

  const missing = ids.filter(id => !ledger.has(id));
  const legacy = await tx.expense.findFirst({
    where: { tripId, id: { in: missing.map(id => expenseId(userId, tripId, id)) } },
    select: { id: true },
  });
  if (legacy) throw new FinanceConflict("IDEMPOTENCY_CONFLICT", "Khoản chi cũ chưa có dữ liệu đối chiếu. Vui lòng tải lại.");

  for (const id of previous) {
    const entry = ledger.get(id);
    if (entry?.status === "CREATED") {
      throw new FinanceConflict("PREVIOUS_REQUEST_COMMITTED", entry.expense
        ? "Yêu cầu trước đã tạo khoản chi." : "Khoản chi trước đã được tạo rồi bị xóa. Vui lòng tải lại.", {
        expenseId: entry.expenseId, expenseVersion: entry.expense?.version ?? null, deleted: !entry.expense,
      });
    }
  }
  // Không có nội dung gốc cho yêu cầu chưa tới. Chỉ CREATED mới dùng payloadHash.
  if (missing.length > 1) await tx.expenseRequest.createMany({
    data: missing.slice(1).map(id => ({ userId, tripId, requestId: id, status: "SUPERSEDED" as const, payloadHash: "" })),
  });
}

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
    if (method === "DELETE") {
      const { expectedVersion } = deleteVersion.parse(input);
      const { count } = await tx.expense.deleteMany({ where: { ...where, version: expectedVersion } });
      requireVersion(count);
      return { id };
    }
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
  const body = createExpense.parse(input);
  const { requestId, previousRequestIds, participantMemberIds, date, ...data } = body;
  const key = requestId && expenseId(userId, tripId, requestId);
  const hash = payloadHash(body);
  if (requestId) {
    const previous = [...new Set(previousRequestIds)].filter(id => id !== requestId);
    const existing = await checkRequests(tx, userId, tripId, requestId, hash, previous);
    if (existing) return existing;
  }
  await validateMembers(tx, tripId, [data.payerMemberId, ...participantMemberIds]);
  await checkTotal(tx, tripId, data.amount);
  const row = await tx.expense.create({
    data: { ...data, id: key, tripId, date: dbDate(date), createdByUserId: userId }, select: { id: true, version: true },
  });
  await tx.expenseParticipant.createMany({ data: participantMemberIds.map(memberId => ({ tripId, expenseId: row.id, memberId })) });
  if (requestId) await tx.expenseRequest.create({
    data: { userId, tripId, requestId, payloadHash: hash, status: "CREATED", expenseId: row.id },
  });
  return row;
}

export function settlementHash(transfer: Parameters<typeof canonicalSettlementKey>[0]) {
  return createHash("sha256").update(canonicalSettlementKey(transfer)).digest("hex");
}

export async function settlement(tx: Tx, actor: TripMember, input: unknown, id?: string) {
  const { tripId, userId } = actor;
  if (id) return tx.settlementRecord.delete({ where: { id, tripId }, select: { id: true } });
  const { requestId, ...transfer } = transferSchema.parse(input);
  const key = { userId, tripId, requestId };
  const hash = settlementHash(transfer);
  // writeTrip giữ khóa chuyến. Lần gửi lại có thể đến sau khi đã tất toán.
  const existing = await tx.settlementRequest.findUnique({ where: { userId_tripId_requestId: key } });
  if (existing) {
    if (existing.payloadHash !== hash)
      throw new FinanceConflict("IDEMPOTENCY_CONFLICT", "Mã thanh toán đã được dùng cho giao dịch khác.");
    if (!existing.settlementId)
      throw new FinanceConflict("SETTLEMENT_DELETED", "Giao dịch này đã được hoàn tác. Không thể ghi lại bằng mã cũ.");
    return { id: existing.settlementId };
  }
  const { fromMemberId, toMemberId, amount } = transfer;
  await validateMembers(tx, tripId, [fromMemberId, toMemberId]);
  const state = await settlementState(actor, tx);
  if (!canSettle(state, { from_member_id: fromMemberId, to_member_id: toMemberId, amount }, true)) {
    throw new AuthError(409, "Giao dịch đã được thanh toán hoặc không khớp công nợ hiện tại.");
  }
  const receipt = await tx.settlementRecord.create({
    data: { tripId, ...transfer, settledByUserId: userId }, select: { id: true },
  });
  await tx.settlementRequest.create({ data: { ...key, payloadHash: hash, settlementId: receipt.id } });
  return receipt;
}
