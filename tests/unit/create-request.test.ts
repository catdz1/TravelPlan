import { expect, test } from "vitest";
import { createHashKey } from "@/server/services/create-request";
import { addActivity, batch, createTrip } from "@/lib/validation/trip";

const requestId = crypto.randomUUID();
const trip = { requestId, title: " Huế ", destination: "Huế", startDate: "2027-01-01", endDate: "2027-01-02" };
const item = { requestId, dayId: "a", title: "Ăn", category: "FOOD", startTime: "09:00", durationMinutes: 60 };
const cart = { requestId, dayId: "a", placeIds: ["x", "y"] };

test("SHA-256 của chuyến bỏ qua mã, thứ tự khóa và khoảng trắng", () => {
  const hash = createHashKey(createTrip.parse(trip));
  expect(hash).toMatch(/^[a-f0-9]{64}$/);
  expect(createHashKey({ place: undefined, ...trip, title: "Huế", requestId: crypto.randomUUID() })).toBe(hash);
  for (const change of [{ place: "hue" }, { endDate: "2027-01-03" }, { totalBudget: 1 }])
    expect(createHashKey({ ...trip, ...change })).not.toBe(hash);
});

test("Hoạt động tính cả vị trí, giờ, tiền và ghi chú sau khi áp dụng mặc định", () => {
  const hash = createHashKey(addActivity.parse(item));
  expect(createHashKey(addActivity.parse({ ...item, placeId: null, note: " ", cost: 0 }))).toBe(hash);
  for (const change of [{ beforeActivityId: "b" }, { dayId: "b" }, { cost: 1 }, { startTime: "10:00" }, { note: "A" }])
    expect(createHashKey(addActivity.parse({ ...item, ...change }))).not.toBe(hash);
});

test("Giỏ giữ thứ tự và phân biệt giờ gợi ý với giờ cố định", () => {
  const hash = createHashKey(batch.parse(cart));
  expect(createHashKey({ ...cart, placeIds: ["y", "x"] })).not.toBe(hash);
  expect(createHashKey({ ...cart, startTime: "08:00" })).not.toBe(hash);
  for (const [schema, body] of [[createTrip, trip], [addActivity, item], [batch, cart]] as const)
    for (const id of [undefined, "bad"]) expect(schema.safeParse({ ...body, requestId: id }).success).toBe(false);
});
