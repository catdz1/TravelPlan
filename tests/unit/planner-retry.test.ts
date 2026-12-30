import { expect, test } from "vitest";
import { patchResult, orderResult } from "@/lib/planner-retry";
import { deleteVersion, reorder } from "@/lib/validation/trip";
import { createExpense } from "@/lib/validation/collab";
import { expenseId } from "@/server/services/finance";
import { SEED_DATA } from "../fixtures/trip";

test("Đối chiếu toàn bộ trường sửa, chỉ công nhận phiên bản mới hơn", () => {
  const item = { ...SEED_DATA.activities[0], version: 2 };
  const patch = { title: " " + item.title, note: item.note, cost: item.cost, place_id: item.place_id,
    duration_minutes: item.duration_minutes, start_time: item.start_time, category: item.category };
  expect(patchResult(item, 1, patch)).toBe("saved");
  expect(patchResult(item, 2, patch)).toBe("retry");
  expect(patchResult(item, 1, { ...patch, note: "khác" })).toBe("conflict");
  expect(patchResult(item, 1, { ...patch, cost: item.cost + 1 })).toBe("conflict");
  expect(patchResult(undefined, 1, patch)).toBe("conflict");
});

test("Đối chiếu thứ tự theo orderIndex, cả độ dài và phiên bản ngày", () => {
  const day = { ...SEED_DATA.days[0], version: 2 };
  const state = { days: [day], activities: SEED_DATA.activities.slice(0, 3).reverse() };
  const ids = SEED_DATA.activities.slice(0, 3).map(a => a.id);
  expect(orderResult(state, day.id, 1, ids)).toBe("saved");
  expect(orderResult(state, day.id, 2, ids)).toBe("retry");
  expect(orderResult(state, day.id, 1, ids.slice(1))).toBe("conflict");
  expect(orderResult(state, day.id, 1, [...ids].reverse())).toBe("conflict");
  expect(orderResult(state, "missing", 1, ids)).toBe("conflict");
});

test("Bắt buộc phiên bản nguyên dương khi sắp xếp và xóa", () => {
  for (const version of [undefined, 0, -1, 1.5, "1", 1]) {
    expect(deleteVersion.safeParse({ expectedVersion: version }).success).toBe(version === 1);
    expect(reorder.safeParse({ dayId: "d", ids: ["a"], expectedDayVersion: version }).success).toBe(version === 1);
  }
});

test("Mã khoản chi phụ thuộc người tạo, chuyến và UUID yêu cầu", () => {
  const key = crypto.randomUUID();
  expect(createExpense.shape.requestId.safeParse(key).success).toBe(true);
  expect(createExpense.shape.requestId.safeParse("sai").success).toBe(false);
  const id = expenseId("u", "t", key);
  expect(id).toMatch(/^[0-9a-f]{64}$/);
  expect(expenseId("u", "t", key)).toBe(id);
  expect(expenseId("x", "t", key)).not.toBe(id);
  expect(expenseId("u", "x", key)).not.toBe(id);
  expect(expenseId("u", "t", crypto.randomUUID())).not.toBe(id);
});
