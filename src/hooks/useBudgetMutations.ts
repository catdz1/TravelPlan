"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { freshExpenses } from "./usePendingExpense";
import { patchDraft, reconcileExpensePatch } from "@/lib/expense-retry";
import { afterCreateError, expenseStorageKey, nextTimestamp, replaceExpenseSession,
  type PendingCreate, type PendingPatch, type PendingExpense } from "@/lib/pending-expense-store";
import { amountSchema } from "@/lib/validation/collab";
import { useTravelMutation, useTripState } from "./useTripState";
import { canonicalExpenseKey, MAX_PREVIOUS_REQUESTS, type ExpenseInput as Input } from "@/lib/expense-request";
import { api, ApiError, deleteVersioned } from "@/services/api";
import { toActivityCategory } from "@/lib/category-theme";
import type { Expense, SettlementRecord, Transfer } from "@/types/travel";

type Submission = { input: Input; session: { current?: PendingExpense } };
type FetchExpenses = () => Promise<Expense[]>;

function changedElsewhere() {
  return new ApiError(409, "Bản nháp khoản chi đã thay đổi ở cửa sổ khác. Nội dung đang nhập vẫn còn. Hãy đối chiếu bản nháp trước khi thử lưu lại.");
}

async function savePatch(base: string, key: string, entry: PendingPatch, session: Submission["session"], input: Input, fresh: FetchExpenses, retry: boolean) {
  const { expenseId, expectedVersion } = entry.patchTarget;
  let pending = entry;

  async function check() {
    const current = (await fresh()).find(e => e.id === expenseId);
    const result = reconcileExpensePatch(current, input, expectedVersion);
    if (result === "deleted") throw new ApiError(409, "Khoản chi đã bị xóa. Bản nháp vẫn được giữ.");
    if (result === "conflict") throw new ApiError(409, "Có người đã sửa khoản chi trên máy chủ. Hãy tải lại để kiểm tra.");
    if (result === "resolved") replaceExpenseSession(key, session);
    return result;
  }

  if (retry) {
    pending = { ...entry, draft: input, updatedAt: nextTimestamp(entry) };
    if (!replaceExpenseSession(key, session, pending)) throw changedElsewhere();
    if (await check() === "resolved") return;
  }
  // Chỉ thử lại một lần, luôn giữ phiên bản khi tạo.
  for (let attempt = retry ? 1 : 0; attempt <= 1; attempt++) {
    const next = { ...pending, canonicalKey: canonicalExpenseKey(input), outcomeUnknown: true, updatedAt: nextTimestamp(pending) };
    if (!replaceExpenseSession(key, session, next)) throw changedElsewhere();
    pending = next;
    try {
      await api(base + "/" + encodeURIComponent(expenseId), "PATCH", { ...expenseBody(input), expectedVersion }, AbortSignal.timeout(30_000));
      replaceExpenseSession(key, session);
      return;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 409) throw error;
      if (await check() === "resolved") return;
      if (attempt === 1) throw error;
    }
  }
}

async function submitExpense(base: string, key: string, { input, session }: Submission, fresh: FetchExpenses) {
  const stored = session.current;
  if (stored?.phase === "patch") return savePatch(base, key, stored, session, input, fresh, true);

  const canonicalKey = canonicalExpenseKey(input);
  const retry = stored?.canonicalKey === canonicalKey && stored.requestId;
  const requestId = retry || crypto.randomUUID();
  const previousRequestIds = [...(stored?.previousRequestIds ?? [])];
  if (stored?.requestId && !retry) previousRequestIds.push(stored.requestId);
  if (previousRequestIds.length > MAX_PREVIOUS_REQUESTS)
    throw new ApiError(409, "Quá nhiều lần gửi chưa xác định kết quả. Hãy tải lại để kiểm tra ngân sách.");
  const pending: PendingCreate = {
    version: 1, phase: "create", draft: input, canonicalKey, requestId, previousRequestIds,
    outcomeUnknown: true, updatedAt: nextTimestamp(stored),
  };
  if (!replaceExpenseSession(key, session, pending)) throw changedElsewhere();
  try {
    await api(base, "POST", { ...expenseBody(input), requestId, previousRequestIds }, AbortSignal.timeout(30_000));
    replaceExpenseSession(key, session);
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.code === "PREVIOUS_REQUEST_COMMITTED" && !error.details.deleted && error.details.expenseId) {
      const patch = patchDraft(pending, error.details.expenseId);
      if (!replaceExpenseSession(key, session, patch)) throw changedElsewhere();
      return savePatch(base, key, patch, session, input, fresh, false);
    }
    const remaining = afterCreateError(pending, error.status, error.code);
    if (remaining !== pending) replaceExpenseSession(key, session, remaining);
    throw error;
  }
}

function expenseBody(input: Partial<Input>) {
  return {
    date: input.date, description: input.description, amount: input.amount, payerMemberId: input.payer_id,
    participantMemberIds: input.participant_ids, status: input.status?.toUpperCase(),
    category: input.category && toActivityCategory(input.category).toUpperCase(),
  };
}

export type SettlementAction = { settlementId: SettlementRecord["id"] } | (Transfer & { requestId: string });

export function useBudgetMutations() {
  const { id } = useTripState();
  const base = "trips/" + id;
  const userId = useAuth().user?.id;
  const client = useQueryClient();
  return {
    addExpense: useTravelMutation(async (submission: Submission) => {
      const key = expenseStorageKey(userId, id);
      if (!key || !userId || !id) throw new ApiError(401, "Vui lòng đăng nhập lại.");
      await submitExpense(base + "/expenses", key, submission, () => freshExpenses(client, userId, id));
    }, "budget", "always"),
    updateExpense: useTravelMutation(async (args: { id: string; expectedVersion: number; patch: Partial<Input> }) => {
      await api(base + "/expenses/" + args.id, "PATCH", { ...expenseBody(args.patch), expectedVersion: args.expectedVersion });
    }, "budget", "always"),
    removeExpense: useTravelMutation(async (snapshot: Pick<Expense, "id" | "version">) => {
      await deleteVersioned(base + "/expenses", snapshot);
    }, "budget", "always"),
    toggleSettlement: useTravelMutation(async (t: SettlementAction) => {
      if ("settlementId" in t) await api(base + "/settlements/" + t.settlementId, "DELETE");
      else {
        const amount = amountSchema.safeParse(t.amount);
        if (!amount.success) throw new Error(amount.error.issues[0].message);
        try {
          await api(base + "/settlements", "POST", {
            requestId: t.requestId, fromMemberId: t.from_member_id, toMemberId: t.to_member_id, amount: amount.data,
          }, AbortSignal.timeout(30_000));
        } catch (error) {
          if (!(error instanceof ApiError)) throw new Error("Chưa nhận được phản hồi thanh toán. Vui lòng thử lại.");
          if (error.code === "IDEMPOTENCY_CONFLICT")
            throw new ApiError(409, "Mã thanh toán đã được dùng cho giao dịch khác.", error.details);
          if (error.code === "SETTLEMENT_DELETED")
            throw new ApiError(409, "Giao dịch đã được hoàn tác. Không thể ghi lại bằng mã cũ.", error.details);
          throw error;
        }
      }
    }, "budget", "always"),
  };
}
