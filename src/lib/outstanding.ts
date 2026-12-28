import type { SplitCostResult } from "@/types/travel";

export function outstandingByCreditor({ transactions, balances }: SplitCostResult) {
  const outstanding = new Map<string, number>();
  for (const { to_member_id, amount, is_settled } of transactions) {
    if (!is_settled) outstanding.set(to_member_id, (outstanding.get(to_member_id) ?? 0) + amount);
  }
  return balances.filter(b => b.balance > 0).map(b => ({
    ...b, remaining: outstanding.get(b.memberId) ?? 0,
  }));
}
