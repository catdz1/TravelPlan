import type { Expense, Member, SettlementRecord, SplitCostResult, Transfer, TravelState } from "@/types/travel";
import { acceptedMembers } from "./selectors";

export function sameTransfer(a: Transfer, b: Transfer) {
  return a.from_member_id === b.from_member_id && a.to_member_id === b.to_member_id && a.amount === b.amount;
}

export function splitCost(
  members: Member[], expenses: Expense[], settlements: SettlementRecord[] = [], tripId?: string,
): SplitCostResult {
  const resolvedTripId = tripId ?? members[0]?.trip_id;
  const balances = acceptedMembers(members).map(({ id }) => ({ memberId: id, paid: 0, owed: 0, balance: 0 }));
  const transactions: SplitCostResult["transactions"] = [];
  if (!balances.length) return { balances, transactions };

  for (const { payer_id, amount, participant_ids } of expenses) {
    const payer = balances.find(b => b.memberId === payer_id);
    const group = participant_ids.length ? balances.filter(b => participant_ids.includes(b.memberId)) : balances;
    if (!payer || !group.length) throw new Error("Cần người ứng và người chia tiền đã tham gia chuyến đi.");
    payer.paid += amount;
    for (const person of group) person.owed += amount / group.length;
  }

  // Chỉ làm tròn sau khi cộng hết các phần chia.
  let difference = 0;
  for (const person of balances) {
    person.balance = Math.round(person.paid - person.owed) || 0;
    person.owed = person.paid - person.balance;
    difference += person.balance;
  }
  const largest = balances.reduce((a, b) =>
    b.balance > a.balance || (b.balance === a.balance && b.paid > a.paid) ? b : a);
  largest.balance -= difference;
  largest.owed += difference;

  const open = balances.map(b => ({ ...b }));
  while (true) {
    const from = open.reduce((a, b) => b.balance < a.balance ? b : a);
    if (from.balance >= 0) break;
    const to = open.reduce((a, b) => b.balance > a.balance ? b : a);
    const amount = Math.min(-from.balance, to.balance);
    const transfer = { from_member_id: from.memberId, to_member_id: to.memberId, amount };
    transactions.push({ ...transfer, is_settled: settlements.some(s =>
      s.trip_id === resolvedTripId && sameTransfer(s, transfer)) });
    from.balance += amount;
    to.balance -= amount;
  }
  return { balances, transactions };
}

export function canSettle(state: Pick<TravelState, "members" | "expenses" | "settlements" | "trip">, transfer: Transfer) {
  const { transactions } = splitCost(state.members, state.expenses, state.settlements, state.trip.id);
  return transactions.some(t => !t.is_settled && sameTransfer(t, transfer));
}
