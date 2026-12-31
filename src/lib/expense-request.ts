import { toActivityCategory } from "./category-theme";
import type { Expense } from "@/types/travel";

export type ExpenseInput = Omit<Expense, "trip_id" | "id" | "version">;
export const MAX_PREVIOUS_REQUESTS = 32;

type CreateBody = {
  date: string; category: string; amount: number; description: string;
  payerMemberId: string; status?: string; participantMemberIds: string[];
};

export function canonicalExpenseKey(input: ExpenseInput | CreateBody) {
  const local = "participant_ids" in input;
  if (!Number.isSafeInteger(input.amount)) throw new Error("Số tiền phải là số nguyên.");
  return JSON.stringify({
    date: input.date,
    category: (local ? toActivityCategory(input.category) : input.category).toUpperCase(),
    amount: input.amount,
    description: input.description.trim(),
    payer_id: local ? input.payer_id : input.payerMemberId,
    status: (input.status ?? "PAID").toUpperCase(),
    participant_ids: [...new Set(local ? input.participant_ids : input.participantMemberIds)].sort(),
  });
}
