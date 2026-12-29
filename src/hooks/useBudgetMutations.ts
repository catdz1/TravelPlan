"use client";

import { useTravelMutation, useTripState } from "./useTripState";
import { api } from "@/services/api";
import { sameTransfer } from "@/lib/split-cost";
import { toActivityCategory } from "@/lib/category-theme";
import type { Expense, Transfer } from "@/types/travel";

type Input = Omit<Expense, "trip_id" | "id">;
function expenseBody(input: Partial<Input>) {
  return {
    date: input.date, description: input.description, amount: input.amount, payerMemberId: input.payer_id,
    participantMemberIds: input.participant_ids, status: input.status?.toUpperCase(),
    category: input.category && toActivityCategory(input.category).toUpperCase(),
  };
}

export function useBudgetMutations() {
  const { id, data } = useTripState();
  const base = "trips/" + id;
  return {
    addExpense: useTravelMutation(async (input: Input) => {
      await api(base + "/expenses", "POST", expenseBody(input));
    }),
    updateExpense: useTravelMutation(async (args: { id: string; patch: Partial<Input> }) => {
      await api(base + "/expenses/" + args.id, "PATCH", expenseBody(args.patch));
    }),
    removeExpense: useTravelMutation(async (key: string) => {
      await api(base + "/expenses/" + key, "DELETE");
    }),
    toggleSettlement: useTravelMutation(async (t: Transfer) => {
      const paid = data?.settlements.find(s => s.trip_id === id && sameTransfer(s, t));
      if (paid) await api(base + "/settlements/" + paid.id, "DELETE");
      else await api(base + "/settlements", "POST", {
        fromMemberId: t.from_member_id, toMemberId: t.to_member_id, amount: t.amount,
      });
    }),
  };
}
