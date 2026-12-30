import { expect, test } from "vitest";
import { SEED_DATA as seed } from "../fixtures/trip";
import { splitCost } from "@/lib/split-cost";
import { outstandingByCreditor } from "@/lib/outstanding";
import type { SettlementRecord } from "@/types/travel";

const confirmed = seed.expenses.map(e => ({ ...e, status: "paid" as const }));
const paid: SettlementRecord = {
  id: "receipt", trip_id: seed.trip.id, from_member_id: "mem-minh-anh", to_member_id: "mem-hoang-nam",
  amount: 1765000, settled_at: "2027-01-12T10:00:00Z",
};

test("đánh dấu và hoàn tác chỉ tác động đúng giao dịch", () => {
  const result = splitCost(seed.members, confirmed, [paid]);
  expect(result.transactions.map(t => t.is_settled)).toEqual([true, false, false]);
  expect(outstandingByCreditor(result)[0].remaining).toBe(2910000);
  expect(outstandingByCreditor(splitCost(seed.members, confirmed, []))[0].remaining).toBe(4675000);
});

test("không khớp bản ghi khác chuyến, khác số tiền hoặc đảo chiều", () => {
  const result = splitCost(seed.members, confirmed, [
    { ...paid, trip_id: "other" }, { ...paid, amount: 1 },
    { ...paid, from_member_id: paid.to_member_id, to_member_id: paid.from_member_id },
  ]);
  expect(result.transactions.map(t => t.is_settled)).toEqual([false, false, false]);
});

test("tách phần còn phải nhận của hai chủ nợ, kể cả người đã nhận đủ", () => {
  const expenses = [{ ...seed.expenses[0], amount: 600 }, { ...seed.expenses[1], amount: 400 }];
  const result = splitCost(seed.members, expenses, [{ ...paid, amount: 250 }]);
  expect(result.transactions.map(t => t.amount)).toEqual([250, 150, 100]);
  expect(outstandingByCreditor(result).map(b => [b.memberId, b.remaining])).toEqual([
    ["mem-hoang-nam", 100], ["mem-thao-vy", 150],
  ]);
  const allPaid = result.transactions.map((t,i) => ({ ...paid, ...t, id: String(i) }));
  expect(outstandingByCreditor(splitCost(seed.members, expenses, allPaid)).map(b => b.remaining)).toEqual([0,0]);
});
