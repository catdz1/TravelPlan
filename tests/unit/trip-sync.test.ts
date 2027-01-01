import { QueryClient } from "@tanstack/react-query";
import { expect, test } from "vitest";
import { orderDiff } from "@/lib/order-diff";
import { affectedKeys, budgetStatus, canSync, refreshTrip, tripKeys } from "@/lib/trip-queries";
import { ApiError } from "@/services/api";

test("Chỉ ghi vị trí thay đổi khi đổi đầu cuối hoặc xóa", () => {
  const ids = Array.from({ length: 30 }, (_, i) => String(i + 1));
  const rows = ids.map((id, i) => ({ id, orderIndex: i + 1 }));
  expect(orderDiff(rows, ids)).toEqual([]);
  expect(orderDiff(rows, ["30", ...ids.slice(1, -1), "1"])).toEqual([
    { id: "30", orderIndex: 1 }, { id: "1", orderIndex: 30 },
  ]);
  expect(orderDiff(rows, [...ids.slice(0, -2), "30"])).toEqual([{ id: "30", orderIndex: 29 }]);
});

test("Tách chi tiết theo người và chuyến, không làm mới danh mục khi ghi chuyến", () => {
  const detail = tripKeys.trip("u", "t");
  expect(detail).toEqual([...tripKeys.workspace("u"), "t"]);
  expect(detail).not.toEqual(tripKeys.trip("v", "t"));
  expect(detail).not.toEqual(tripKeys.trip("u", "x"));
  expect(tripKeys.places("q=x")).not.toEqual(tripKeys.places("q=y"));
  for (const kind of ["packing", "activity", "budget"] as const)
    expect(affectedKeys("u", "t", kind)).toEqual([detail]);
  expect(affectedKeys("u", "t", "settings")).toEqual([detail, tripKeys.trips("u")]);
  expect(affectedKeys("u", "t", "members")).toEqual([detail, tripKeys.trips("u"), tripKeys.invitations("u")]);
});

test("Tạm dừng khi bận, xung đột hoặc mất quyền, tiếp tục sau lỗi tạm thời", () => {
  expect(canSync(true, null)).toBe(false);
  expect(canSync(false, null)).toBe(true);
  for (const code of [401,403,404,409]) expect(canSync(false, new ApiError(code, ""))).toBe(false);
  expect(canSync(false, new ApiError(503, ""))).toBe(true);
});

test("Badge ưu tiên thao tác đang ghi và giữ lỗi chưa giải quyết", () => {
  expect(budgetStatus([])).toBe("saved");
  expect(budgetStatus(["pending","error"])).toBe("saving");
  expect(budgetStatus(["success","error"])).toBe("failed");
  expect(budgetStatus(["success"])).toBe("saved");
});

test("Lưu bản nháp chỉ đánh dấu cũ chi tiết đúng tài khoản và chuyến", async () => {
  const client = new QueryClient();
  const keys = [tripKeys.trip("u", "t"), tripKeys.trip("v", "t"), tripKeys.trip("u", "x"),
    tripKeys.trips("u"), tripKeys.invitations("u"), tripKeys.places("")];
  keys.forEach(key => client.setQueryData(key, key.join("/")));
  await refreshTrip(client, "u", "t", "packing");
  expect(keys.map(key => client.getQueryState(key)?.isInvalidated)).toEqual([true, false, false, false, false, false]);
  expect(keys.map(key => client.getQueryData(key))).toEqual(keys.map(key => key.join("/")));
  client.clear();
});
