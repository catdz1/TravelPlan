import { afterEach, expect, test, vi } from "vitest";
import { SEED_DATA as seed } from "../fixtures/trip";
import {
  budgetKpi, categoryBreakdown, checklistProgress, dailyRoutes, daySummary, estimatedCost, sharePreview,
  totalDestinations, tripTiming,
} from "@/lib/selectors";

afterEach(() => { vi.useRealTimers(); });

test("lộ trình giữ thứ tự hoạt động, bỏ ngày thiếu tọa độ và đếm đủ các ngày đi cùng tuyến", () => {
  const [a, b] = seed.places;
  const first = { ...seed.activities[0], place_id: a.id, order_index: 1 };
  const last = { ...first, place_id: b.id, order_index: 3 };
  const missing = { ...first, place_id: "unknown", order_index: 2 };
  const day = daySummary(first.day_id, [last, missing, first]);
  const single = { items: [last] };
  expect(dailyRoutes([single, { items: [first] }], seed.places)).toEqual([]);
  expect(dailyRoutes([day, single, day], seed.places)).toEqual([]);
  const complete = { items: [last, first] };
  expect(dailyRoutes([complete, single, complete], seed.places)).toEqual([
    { count: 2, points: [{ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }] },
  ]);
});

test("đếm ngày theo giờ Việt Nam và tính cả hai ngày biên", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-28T07:00:00Z"));
  expect(tripTiming(seed.trip)).toEqual({ status: "upcoming", daysUntilStart: 12 });
  vi.setSystemTime(new Date("2027-01-08T17:00:00Z"));
  expect(tripTiming(seed.trip)).toEqual({ status: "ongoing", daysUntilStart: 0 });
  vi.setSystemTime(new Date("2027-01-12T16:59:59Z"));
  expect(tripTiming(seed.trip).status).toBe("ongoing");
  vi.setSystemTime(new Date("2027-01-12T17:00:00Z"));
  expect(tripTiming(seed.trip)).toEqual({ status: "completed", daysUntilStart: 0 });
});

test("bản xem trước có đủ 4 ngày, loại tọa độ trống và điểm trùng", () => {
  const preview = sharePreview(seed);
  expect(seed.activities).toHaveLength(12);
  expect(preview).toMatchObject({ destinations: 9, estimatedCost: 12500000, accepted: 4, pending: 0 });
  expect(totalDestinations([...seed.activities, ...seed.activities])).toBe(9);
  expect(preview.days.map(d => [d.items.length, d.cost, d.durationMinutes])).toEqual([
    [3, 5600000, 360], [3, 4660000, 510], [4, 1540000, 570], [2, 700000, 165],
  ]);
  expect(checklistProgress(seed.checklist)).toEqual({ checked: 3, total: 6 });
});

test("tổng theo hoạt động độc lập với chi thực tế và không đổi thứ tự đầu vào", () => {
  const items = [...seed.activities].reverse();
  const before = structuredClone(items);
  expect(daySummary("day-1", items).items.map(a => a.id)).toEqual(["act-1", "act-2", "act-3"]);
  expect(items).toEqual(before);
  expect(estimatedCost(items.slice(1))).toBe(12300000);
  expect(budgetKpi({ ...seed, activities: [] })).toEqual({
    totalSpent: 12000000, remaining: 8000000, percentUsed: 60, averagePerPerson: 3000000, level: "safe",
  });
});

test("thống kê đủ năm nhóm, chỉ tính khoản mua sắm sau khi xác nhận", () => {
  expect(categoryBreakdown(seed.expenses).find(r => r.category === "Mua sắm")).toMatchObject({ amount: 0, percent: 0 });
  const rows = categoryBreakdown(seed.expenses.map(e => ({ ...e, status: "paid" }))).sort((a,b) => b.amount - a.amount);
  expect(rows.map(r => [r.category, r.amount, r.percent])).toEqual([
    ["Tham quan", 4600000, 36.8], ["Lưu trú", 4200000, 33.6], ["Ăn uống", 2300000, 18.4],
    ["Di chuyển", 900000, 7.2], ["Mua sắm", 500000, 4],
  ]);
});

test.each([[7999, "safe"], [8000, "warning"], [10000, "warning"], [10001, "danger"]] as const)(
  "ngưỡng chi %i trên 10.000 đồng", (amount, level) => {
    const state = { ...seed, trip: { ...seed.trip, total_budget: 10000 }, expenses: [{ ...seed.expenses[0], amount }] };
    expect(budgetKpi(state)).toMatchObject({ level, remaining: 10000 - amount, percentUsed: amount / 100 });
  },
);

test("ngân sách rỗng không chia cho 0", () => {
  expect(categoryBreakdown([]).map(r => r.percent)).toEqual([0, 0, 0, 0, 0]);
  expect(budgetKpi({ ...seed, members: [], expenses: [], trip: { ...seed.trip, total_budget: 0 } }))
    .toEqual({ totalSpent: 0, remaining: 0, percentUsed: 0, averagePerPerson: 0, level: "safe" });
});
