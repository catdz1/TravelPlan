"use client";

import { amountSchema } from "@/lib/validation/collab";
import { useTravelMutation, useTripState } from "./useTripState";
import { api, deleteVersioned } from "@/services/api";
import { toActivityCategory } from "@/lib/category-theme";
import type { Expense, SplitCostResult } from "@/types/travel";

type Input = Omit<Expense, "trip_id" | "id" | "version">;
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
    addExpense: useTravelMutation(async (input: Input & { requestId: string }) => {
      await api(base + "/expenses", "POST", { ...expenseBody(input), requestId: input.requestId });
    }, "budget", "always"),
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
