import type { SplitCostResult } from "@/types/travel";

export function outstandingByCreditor({ balances }: SplitCostResult) {
  return balances.filter(b => b.balance > 0 || (b.balance === 0 && b.paid > b.owed)).map(b => ({
    ...b, remaining: b.balance,
  }));
}
