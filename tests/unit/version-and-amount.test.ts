import { expect, test } from "vitest";
import { patchActivity } from "@/lib/validation/trip";
import { amountSchema, expensePatch, transferSchema, withinTripLimit, MAX_EXPENSE_AMOUNT, MAX_TRIP_TOTAL_AMOUNT } from "@/lib/validation/collab";
import { requireVersion } from "@/server/services/version";

test.each([-1, 0, 1])("biên số tiền và tổng chuyến, chênh lệch %i đồng", delta => {
  const amount = MAX_EXPENSE_AMOUNT + delta;
  expect(amountSchema.safeParse(amount).success).toBe(delta <= 0);
  expect(transferSchema.safeParse({ requestId: crypto.randomUUID(), fromMemberId: "a", toMemberId: "b", amount }).success).toBe(delta <= 0);
  expect(withinTripLimit(MAX_TRIP_TOTAL_AMOUNT - 10, 10 + delta)).toBe(delta <= 0);
});

test("chặn số tiền sai và tổng không an toàn", () => {
  for (const value of [0, -1, 1.1, NaN, Infinity, Number.MAX_SAFE_INTEGER]) expect(amountSchema.safeParse(value).success).toBe(false);
  expect(withinTripLimit(Number.MAX_SAFE_INTEGER, 1)).toBe(false);
});

test("bắt buộc phiên bản và ít nhất một trường sửa", () => {
  for (const expectedVersion of [undefined, 0, -1, 1.5, "1"]) {
    expect(patchActivity.safeParse({ expectedVersion, note: "A" }).success).toBe(false);
    expect(expensePatch.safeParse({ expectedVersion, amount: 10 }).success).toBe(false);
  }
  expect(patchActivity.safeParse({ expectedVersion: 1 }).success).toBe(false);
  expect(expensePatch.safeParse({ expectedVersion: 1 }).success).toBe(false);
  expect(requireVersion({ version: 2 })).toEqual({ version: 2 });
  for (const row of [null, undefined]) expect(() => requireVersion(row)).toThrow(expect.objectContaining({ status: 409 }));
});
