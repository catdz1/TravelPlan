import { expect, test } from "vitest";
import { SEED_DATA as seed } from "../fixtures/trip";
import { canSettle, splitCost } from "@/lib/split-cost";
import { budgetKpi } from "@/lib/selectors";
import type { Member } from "@/types/travel";

const pending: Member = { ...seed.members[0], id: "invite", role: "viewer", invite_status: "pending", is_current_user: false };

const [a, b, c] = seed.members.map(m => m.id);
const bill = { ...seed.expenses[0], payer_id: a, participant_ids: [a, b], amount: 200000 };
const payment = { trip_id: seed.trip.id, from_member_id: b, to_member_id: a,
  id: "first", amount: 40000, settled_at: "2027-01-12T10:00:00Z" };

test("trả từng phần, tất toán, hoàn tác và sửa hoặc xóa khoản chi", () => {
  const members = seed.members.slice(0, 2);
  const rest = { ...payment, id: "second", amount: 60000 };
  const check = (expenses: typeof seed.expenses, payments: typeof payment[], due: number) => {
    const result = splitCost(members, expenses, payments);
    expect(result.balances.map(t => t.balance)).toEqual([due, -due || 0]);
    expect(result.transactions.filter(t => !t.is_settled)).toEqual(due ? [{
      from_member_id: due > 0 ? b : a, to_member_id: due > 0 ? a : b, amount: Math.abs(due), is_settled: false,
    }] : []);
    return result;
  };
  check([bill], [], 100000);
  expect(check([bill], [payment], 60000).balances[0]).toMatchObject({ paid: 200000, owed: 100000 });
  check([bill], [payment, payment], 60000);
  check([bill], [payment, rest], 0);
  check([bill], [rest], 40000);
  check([{ ...bill, amount: 300000 }], [payment, rest], 50000);
  check([], [payment, rest], -100000);
  check([], [], 0);
});

test("nhiều người trả chéo, chia tùy chỉnh và khoản chờ xác nhận vẫn cân bằng", () => {
  const members = seed.members.slice(0, 3);
  const expenses = [bill, { ...bill, id: "food", payer_id: b, participant_ids: [b, c], amount: 60000, status: "pending" as const },
    { ...bill, id: "taxi", payer_id: c, participant_ids: [a, c], amount: 20000 }];
  const settlements = [payment, { ...payment, id: "third", from_member_id: c, amount: 15000 }];
  const { balances, transactions } = splitCost(members, expenses, settlements);
  expect(balances.map(t => t.balance)).toEqual([35000, -30000, -5000]);
  expect(balances.reduce((sum, t) => sum + t.balance, 0)).toBe(0);
  expect(transactions.filter(t => !t.is_settled).map(t => t.amount)).toEqual([30000, 5000]);
  expect(canSettle({ members, expenses, settlements, trip: seed.trip }, { ...payment, amount: 30000 })).toBe(true);
});

test("hai khoản thanh toán cùng số tiền có mã riêng, không nhầm khoản còn thiếu với lịch sử", () => {
  const state = { members: seed.members.slice(0, 2), expenses: [bill], settlements: [{ ...payment, amount: 50000 }], trip: seed.trip };
  const half = state.settlements[0];
  expect(canSettle(state, half)).toBe(true);
  state.settlements.push({ ...half, id: "another" });
  expect(canSettle(state, half)).toBe(false);
  expect(splitCost(state.members, state.expenses, state.settlements).balances.map(t => t.balance)).toEqual([0, 0]);
});

test("chỉ nhận số đồng dương đúng chiều, không vượt khoản còn thiếu và không nhận lại khi đã tất toán", () => {
  const state = { members: seed.members.slice(0, 2), expenses: [bill], settlements: [payment], trip: seed.trip };
  expect(canSettle(state, payment, true)).toBe(true);
  for (const amount of [0, -1, 1.5, 60001]) expect(canSettle(state, { ...payment, amount }, true)).toBe(false);
  expect(canSettle(state, { ...payment, from_member_id: a, to_member_id: b }, true)).toBe(false);
  state.settlements.push({ ...payment, id: "second", amount: 60000 });
  expect(canSettle(state, payment, true)).toBe(false);
});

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
