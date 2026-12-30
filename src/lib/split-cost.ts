import type { Expense, Member, SettlementRecord, SplitCostResult, Transfer, TravelState } from "@/types/travel";
import { acceptedMembers } from "./selectors";

export function sameTransfer(a: Transfer, b: Transfer) {
  return a.from_member_id === b.from_member_id && a.to_member_id === b.to_member_id && a.amount === b.amount;
}

export function splitCost(
  members: Member[], expenses: Expense[], settlements: SettlementRecord[] = [], tripId?: string,
): SplitCostResult {
  const resolvedTripId = tripId ?? members.find(m => m.invite_status === "accepted")?.trip_id;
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

  // Khoản chuyển thực tế làm thay đổi số dư, không thay đổi chi phí đã ứng hay phần chịu.
  const byMember = new Map(balances.map(b => [b.memberId, b]));
  const receipts = new Map<string, SettlementRecord | null>();
  for (const record of settlements) {
    if (record.trip_id !== resolvedTripId) continue;
    const prior = receipts.get(record.id);
    // Cùng mã chỉ tính một lần. Bỏ qua mã có dữ liệu mâu thuẫn.
    if (prior === undefined) receipts.set(record.id, record);
    else if (prior && !sameTransfer(prior, record)) receipts.set(record.id, null);
  }
  for (const record of receipts.values()) {
    if (!record) continue;
    const { from_member_id, to_member_id, amount } = record;
    const from = byMember.get(from_member_id);
    const to = byMember.get(to_member_id);
    if (!from || !to || from === to || !Number.isSafeInteger(amount) || amount <= 0) continue;
    from.balance += amount;
    to.balance -= amount;
    transactions.push({ from_member_id, to_member_id, amount, is_settled: true, settlement_id: record.id });
  }

  const open = balances.map(b => ({ ...b }));
  while (true) {
    const from = open.reduce((a, b) => b.balance < a.balance ? b : a);
    if (from.balance >= 0) break;
    const to = open.reduce((a, b) => b.balance > a.balance ? b : a);
    const amount = Math.min(-from.balance, to.balance);
    transactions.push({ from_member_id: from.memberId, to_member_id: to.memberId, amount, is_settled: false });
    from.balance += amount;
    to.balance -= amount;
  }
  return { balances, transactions };
}

export function canSettle(
  state: Pick<TravelState, "members" | "expenses" | "settlements" | "trip">, transfer: Transfer, allowPartial = false,
) {
  const { transactions } = splitCost(state.members, state.expenses, state.settlements, state.trip.id);
  return Number.isSafeInteger(transfer.amount) && transfer.amount > 0 && transactions.some(t =>
    !t.is_settled && t.from_member_id === transfer.from_member_id && t.to_member_id === transfer.to_member_id &&
    (allowPartial ? transfer.amount <= t.amount : transfer.amount === t.amount));
}
