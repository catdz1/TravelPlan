"use client";

import { amountSchema } from "@/lib/validation/collab";
import { useTravelMutation, useTripState } from "./useTripState";
import { canonicalExpenseKey, MAX_PREVIOUS_REQUESTS, type ExpenseInput as Input } from "@/lib/expense-request";
import { api, ApiError, deleteVersioned } from "@/services/api";
import { toActivityCategory } from "@/lib/category-theme";
import type { Expense, SplitCostResult } from "@/types/travel";

export type ExpenseDraft = { input: Input } & (
  | { target?: undefined; key: string; requestId: string; previousRequestIds: string[] }
  | { target: string }
);

type Submission = {
  input: Input;
  draft?: ExpenseDraft;
  remember: (draft: ExpenseDraft | undefined) => void;
};

async function submitExpense(base: string, { input, draft, remember }: Submission) {
  const body = expenseBody(input);
  let target = draft?.target;
  if (draft?.target === undefined) {
    const key = canonicalExpenseKey(input);
    const retry = draft?.key === key;
    const requestId = retry ? draft.requestId : crypto.randomUUID();
    const previousRequestIds = !draft ? [] : retry ? draft.previousRequestIds : [...draft.previousRequestIds, draft.requestId];
    if (previousRequestIds.length > MAX_PREVIOUS_REQUESTS) {
      throw new ApiError(409, "Quá nhiều lần gửi chưa xác định kết quả. Hãy tải lại để kiểm tra ngân sách.");
    }
    try {
      await api(base, "POST", { ...body, requestId, previousRequestIds }, AbortSignal.timeout(30_000));
    } catch (error) {
      if (!(error instanceof ApiError) || error.status >= 500 || error.status === 408) {
        remember({ input, key, requestId, previousRequestIds });
        throw error;
      }
      if (error.code !== "PREVIOUS_REQUEST_COMMITTED" || error.details.deleted || !error.details.expenseId) {
        // Lỗi chắc chắn không ghi thêm mã chờ, nhưng không quên các lần mất phản hồi trước đó.
        if (draft) remember({ ...draft, input });
        throw error;
      }
      target = error.details.expenseId;
    }
  }
  if (target) {
    // Giữ đích sửa nếu mất phản hồi PATCH. Chỉ sửa phiên bản vừa tạo.
    remember({ input, target });
    await api(base + "/" + encodeURIComponent(target), "PATCH", { ...body, expectedVersion: 1 }, AbortSignal.timeout(30_000));
  }
  remember(undefined);
}

function expenseBody(input: Partial<Input>) {
  return {
    date: input.date, description: input.description, amount: input.amount, payerMemberId: input.payer_id,
    participantMemberIds: input.participant_ids, status: input.status?.toUpperCase(),
    category: input.category && toActivityCategory(input.category).toUpperCase(),
  };
}

export function useBudgetMutations() {
  const { id } = useTripState();
  const base = "trips/" + id;
  return {
    addExpense: useTravelMutation((submission: Submission) => submitExpense(base + "/expenses", submission), "budget", "always"),
    updateExpense: useTravelMutation(async (args: { id: string; expectedVersion: number; patch: Partial<Input> }) => {
      await api(base + "/expenses/" + args.id, "PATCH", { ...expenseBody(args.patch), expectedVersion: args.expectedVersion });
    }, "budget", "always"),
    removeExpense: useTravelMutation(async (snapshot: Pick<Expense, "id" | "version">) => {
      await deleteVersioned(base + "/expenses", snapshot);
    }, "budget", "always"),
    toggleSettlement: useTravelMutation(async (t: SplitCostResult["transactions"][number]) => {
      if (t.is_settled) await api(base + "/settlements/" + t.settlement_id, "DELETE");
      else {
        const amount = amountSchema.safeParse(t.amount);
        if (!amount.success) throw new Error(amount.error.issues[0].message);
        await api(base + "/settlements", "POST", {
          fromMemberId: t.from_member_id, toMemberId: t.to_member_id, amount: amount.data,
        });
      }
    }, "budget", "always"),
  };
}
