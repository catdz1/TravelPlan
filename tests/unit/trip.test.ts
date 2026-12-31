import { expect, test } from "vitest";
import { addActivity, patchActivity, createTrip, patchTrip, coverSchema, dayCount, isoDay, dbDate, shiftDay, reorder } from "@/lib/validation/trip";
import { sanitizeNextPath } from "@/lib/validation/auth";

const trip = { requestId: crypto.randomUUID(), title: "Đi biển", destination: "Đà Nẵng", startDate: "2028-02-01", endDate: "2028-03-01" };

test("tạo chuyến tối đa 30 ngày, đếm cả hai đầu và không nhận trường đặc quyền", () => {
  expect(dayCount(trip.startDate, trip.endDate)).toBe(30);
  expect(createTrip.parse(trip)).toEqual(trip);
  expect(createTrip.safeParse({ ...trip, endDate: "2028-03-02" }).success).toBe(false);
  expect(createTrip.safeParse({ ...trip, isTemplate: true }).success).toBe(false);
  expect(createTrip.safeParse({ ...trip, startDate: "2028-02-30" }).success).toBe(false);
  expect(createTrip.safeParse({ ...trip, templateSlug: "x" }).success).toBe(false);
});

test("chỉnh sửa một phần không đổi chủ sở hữu, ngân sách hay ngày sai bị chặn", () => {
  expect(patchTrip.parse({ title: " Đổi tên " })).toEqual({ title: "Đổi tên" });
  for (const input of [{}, { role: "OWNER" }, { totalBudget: -1 }, { totalBudget: 2147483648 },
    { startDate: "2027-02-10", endDate: "2027-02-09" }]) expect(patchTrip.safeParse(input).success).toBe(false);
});

test("ngày UTC và dời lịch qua năm mới, năm nhuận", () => {
  expect(dbDate("2027-01-09").toISOString()).toBe("2027-01-09T00:00:00.000Z");
  expect(isoDay(dbDate("2028-02-29"))).toBe("2028-02-29");
  expect([0,1,2,3].map(i => shiftDay("2027-12-30",i))).toEqual(["2027-12-30","2027-12-31","2028-01-01","2028-01-02"]);
  expect(shiftDay("2028-02-28",1)).toBe("2028-02-29");
});

test("ảnh bìa chỉ dùng đường dẫn ảnh nội bộ an toàn hoặc HTTPS", () => {
  for (const url of ["/images/trips/hoi-an.jpg","https://example.org/a.jpg"]) expect(coverSchema.safeParse(url).success).toBe(true);
  for (const url of ["javascript:alert(1)","data:text/html,x","//example.org","/images/../api","http://example.com","https:///"])
    expect(coverSchema.safeParse(url).success).toBe(false);
});

test("hoạt động đúng giờ, bản vá không ghi đè chi phí và ghi chú", () => {
  const input = { requestId: crypto.randomUUID(), dayId: "d1", title: "Ăn tối", category: "FOOD", startTime: "19:00", durationMinutes: 60 };
  expect(addActivity.parse(input)).toMatchObject({ note: "", cost: 0 });
  expect(patchActivity.parse({ startTime: "08:00", expectedVersion: 1 })).toEqual({ startTime: "08:00", expectedVersion: 1 });
  for (const patch of [{ startTime: "24:00" }, { durationMinutes: 0 }, { dayId: "other" }, { orderIndex: 4 }])
    expect(patchActivity.safeParse({ ...patch, expectedVersion: 1 }).success).toBe(false);
  expect(reorder.safeParse({ dayId: "d1", expectedDayVersion: 1, ids: ["x","x"] }).success).toBe(false);
});

test("đăng nhập mặc định tới workspace và giữ nguyên next hợp lệ", () => {
  expect(sanitizeNextPath()).toBe("/workspace");
  expect(sanitizeNextPath("/trips/new?destination=Hu%E1%BA%BF")).toBe("/trips/new?destination=Hu%E1%BA%BF");
});
