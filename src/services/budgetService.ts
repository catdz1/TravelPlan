import type { Expense, Transfer, TravelState } from "@/types/travel";
import { sameTransfer, splitCost } from "@/lib/split-cost";
import { byId, loadState, updateState } from "./storage";

type ExpenseInput = Omit<Expense, "id" | "trip_id">;
export const getExpenses = async () => loadState().expenses;

function validate(s: TravelState, expense: Expense) {
  if (!Number.isSafeInteger(expense.amount) || expense.amount <= 0)
    throw new Error("Số tiền phải là số nguyên dương.");
  splitCost(s.members, [expense], s.settlements, s.trip.id);
  return expense;
}

export const addExpense = async (input: ExpenseInput) => updateState(s => {
  const item = validate(s, { ...input, trip_id: s.trip.id, id: crypto.randomUUID() });
  s.expenses.push(item);
  return item;
});

export const updateExpense = async ({ id, patch }: { id: string; patch: Partial<ExpenseInput> }) =>
  updateState(s => validate(s, Object.assign(byId(s.expenses, id), patch)));

export const removeExpense = async (id: string) => updateState(s => {
  s.expenses = s.expenses.filter(e => e.id !== id);
});

function mark(s: TravelState, { from_member_id, to_member_id, amount }: Transfer) {
  const transfer = { from_member_id, to_member_id, amount };
  if (!splitCost(s.members, s.expenses, s.settlements, s.trip.id).transactions.some(t => sameTransfer(t, transfer)))
    throw new Error("Giao dịch không khớp với công nợ hiện tại.");
  if (!s.settlements.some(t => sameTransfer(t, transfer))) {
    s.settlements.push({ ...transfer, id: crypto.randomUUID(), trip_id: s.trip.id, settled_at: new Date().toISOString() });
  }
}

export const addSettlement = async (transfer: Transfer) => updateState(s => mark(s, transfer));
export const removeSettlement = async (id: string) => updateState(s => {
  s.settlements = s.settlements.filter(t => t.id !== id);
});
export const toggleSettlement = async (transfer: Transfer) => updateState(s => {
  const match = s.settlements.find(t => sameTransfer(t, transfer));
  if (match) s.settlements = s.settlements.filter(t => t !== match);
  else mark(s, transfer);
});
