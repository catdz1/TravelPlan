import { expect, test } from "vitest";
import { SEED_DATA as seed } from "../fixtures/trip";
import { splitCost } from "@/lib/split-cost";
import { budgetKpi } from "@/lib/selectors";
import type { Member } from "@/types/travel";

const pending: Member = { ...seed.members[0], id: "invite", role: "viewer", invite_status: "pending", is_current_user: false };

test("tất cả chứng từ tạo đúng ba giao dịch trả về Phạm Hoàng Nam", () => {
  const { transactions, balances } = splitCost(seed.members, seed.expenses);
  const nam = seed.members.find(m => m.name === "Phạm Hoàng Nam")!;
  expect(transactions).toEqual([
    { from_member_id: "mem-minh-anh", to_member_id: nam.id, amount: 1765000, is_settled: false },
    { from_member_id: "mem-thao-vy", to_member_id: nam.id, amount: 1725000, is_settled: false },
    { from_member_id: "mem-tuan-kiet", to_member_id: nam.id, amount: 1185000, is_settled: false },
  ]);
  expect(balances.find(b => b.memberId === nam.id)).toMatchObject({ paid: 7800000, owed: 3125000, balance: 4675000 });
  expect(transactions.reduce((sum,t) => sum + t.amount, 0)).toBe(4675000);
});

test("lời mời đang chờ không thay đổi công nợ", () => {
  const members = [...seed.members, pending];
  expect(splitCost(members, seed.expenses)).toEqual(splitCost(seed.members, seed.expenses));
  expect(budgetKpi({ ...seed, members }).averagePerPerson).toBe(3125000);
});

test("chỉ chia cho người đã tham gia nằm trong danh sách chỉ định", () => {
  const expense = { ...seed.expenses[0], amount: 1200, participant_ids: ["mem-minh-anh", "mem-thao-vy", pending.id] };
  const { balances } = splitCost([...seed.members, pending], [expense]);
  expect(Object.fromEntries(balances.map(b => [b.memberId, b.balance]))).toEqual({
    "mem-minh-anh": -600, "mem-hoang-nam": 1200, "mem-thao-vy": -600, "mem-tuan-kiet": 0,
  });
  expect(() => splitCost([...seed.members, pending], [{ ...expense, participant_ids: [pending.id] }])).toThrow(/đã tham gia/);
});

test.each([[100, 33], [101, 34]])("bù sai số một đồng khi chia %i đồng cho ba người", (amount, share) => {
  const members = seed.members.slice(0, 3);
  const { balances, transactions } = splitCost(members, [{ ...seed.expenses[0], amount }]);
  expect(balances.map(b => b.balance)).toEqual([-share, 2 * share, -share]);
  expect(balances.reduce((n,b) => n + b.owed, 0)).toBe(amount);
  expect(transactions.map(t => t.amount)).toEqual([share, share]);
});

test("không có thành viên thì không phát sinh giao dịch", () => {
  expect(splitCost([], [])).toEqual({ balances: [], transactions: [] });
  expect(splitCost([pending], [])).toEqual({ balances: [], transactions: [] });
});

test("đối chiếu thanh toán theo chuyến chỉ định dù lời mời đầu tiên thuộc chuyến khác", () => {
  const members = [{ ...pending, trip_id: "other" }, ...seed.members];
  const record = {
    id: "payment", trip_id: seed.trip.id, settled_at: "2027-01-12T12:00:00Z",
    from_member_id: "mem-minh-anh", to_member_id: "mem-hoang-nam", amount: 1765000,
  };
  const result = splitCost(members, seed.expenses, [record], seed.trip.id);
  expect(result.transactions.map(t => t.is_settled)).toEqual([true, false, false]);
  expect(splitCost(members, seed.expenses, [record], "other").transactions[0].is_settled).toBe(false);
});
