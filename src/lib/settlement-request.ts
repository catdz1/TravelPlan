type Transfer = { fromMemberId: string; toMemberId: string; amount: number };

export function canonicalSettlementKey({ fromMemberId, toMemberId, amount }: Transfer) {
  if (!Number.isSafeInteger(amount)) throw new Error("Số tiền phải là số nguyên.");
  return JSON.stringify({ fromMemberId: fromMemberId.trim(), toMemberId: toMemberId.trim(), amount });
}
