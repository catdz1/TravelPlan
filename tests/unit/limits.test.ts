import { expect, test, vi } from "vitest";
import { batch, checklistSchema, createTrip, noteSchema, reorder, shiftDay } from "@/lib/validation/trip";
import { amountSchema, expenseRequestIds, participants } from "@/lib/validation/collab";
import { MAX_BODY_BYTES } from "@/lib/validation/limits";
import { readBody } from "@/server/services/body";

const list = (length: number) => Array.from({ length }, (_, i) => "id" + i);
const requestId = crypto.randomUUID();
const dayId = "day";

test("Biên ngày, ghi chú, vật dụng và số tiền", () => {
  const startDate = "2028-02-01";
  for (const count of [0, 1, 30, 31]) {
    const trip = { title: "Huế", destination: "Huế", requestId, startDate, endDate: shiftDay(startDate, count - 1) };
    expect(createTrip.safeParse(trip).success).toBe(count === 1 || count === 30);
  }
  for (const n of [0, 1, 250, 251, 4000, 4001]) {
    const label = "ế".repeat(n);
    expect(checklistSchema.safeParse({ label }).success).toBe(n > 0 && n <= 250);
    expect(noteSchema.safeParse({ content: label }).success).toBe(n > 0 && n <= 4000);
  }
  expect(amountSchema.parse(2147483647)).toBe(2147483647);
  expect(amountSchema.safeParse(2147483648).success).toBe(false);
});

test("Biên mảng thêm hàng loạt, sắp xếp và tra cứu yêu cầu", () => {
  for (const n of [0, 1, 500, 501]) {
    const ids = list(n);
    expect(reorder.safeParse({ ids, dayId, expectedDayVersion: 1 }).success).toBe(n > 0 && n <= 500);
    expect(batch.safeParse({ placeIds: ids, dayId, requestId }).success).toBe(n > 0 && n <= 500);
  }
  for (const n of [0, 1, 33, 34]) {
    const query = list(n).map(() => crypto.randomUUID()).join(",");
    expect(expenseRequestIds.safeParse(query).success).toBe(n > 0 && n <= 33);
  }
});

test("Giới hạn mảng thô và số người chia phân biệt", () => {
  for (const n of [0, 1, 100, 101]) expect(participants.safeParse(list(n)).success).toBe(n > 0 && n <= 100);
  expect(participants.parse([...list(100), ...Array(400).fill("id0")])).toEqual(list(100));
  expect(participants.safeParse(Array(501).fill("id0")).success).toBe(false);
});

test("Đọc JSON vừa đủ số byte UTF-8 dù cắt giữa một ký tự", async () => {
  const value = "a".repeat(MAX_BODY_BYTES - 5) + "ế";
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  expect(bytes.length).toBe(MAX_BODY_BYTES);
  const body = new ReadableStream({
    start(c) { c.enqueue(bytes.slice(0, -2)); c.enqueue(bytes.slice(-2)); c.close(); },
  });
  await expect(readBody(new Request("http://localhost", { method: "POST", body, duplex: "half" } as RequestInit))).resolves.toBe(value);
  await expect(readBody(new Request("http://localhost"))).rejects.toThrow(SyntaxError);
});

test.each([{}, { "Content-Length": "1" }])("Dừng ngay ở byte dư đầu tiên, header %j", async headers => {
  const cancel = vi.fn();
  const body = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode('"' + "a".repeat(MAX_BODY_BYTES - 4) + 'ế"'));
    },
    cancel,
  });
  const req = new Request("http://localhost", { method: "POST", headers, body, duplex: "half" } as RequestInit);
  await expect(readBody(req)).rejects.toMatchObject({ status: 413 });
  expect(cancel).toHaveBeenCalledOnce();
});

test.each([{}, { "Content-Length": "1" }, { "Content-Length": "8193" }])
("Giới hạn Auth dừng stream UTF-8 vượt 8.192 byte, header %j", async headers => {
  const cancel = vi.fn();
  const raw = JSON.stringify({ text: "ế😀".repeat(1200) });
  const bytes = new TextEncoder().encode(raw);
  expect(raw.length).toBeLessThan(8192);
  expect(bytes.byteLength).toBeGreaterThan(8192);
  const body = new ReadableStream({
    start(controller) { controller.enqueue(bytes); },
    cancel,
  });
  const request = new Request("http://localhost", { method: "POST", headers, body, duplex: "half" } as RequestInit);
  await expect(readBody(request, 8192, {})).rejects.toMatchObject({ status: 413 });
  expect(cancel).toHaveBeenCalledOnce();
});

test("Giới hạn Auth nhận body rỗng và JSON đúng 8.192 byte", async () => {
  const text = "ế" + "a".repeat(8187);
  const body = JSON.stringify(text);
  expect(new TextEncoder().encode(body).byteLength).toBe(8192);
  await expect(readBody(new Request("http://localhost", { method: "POST", body }), 8192, {})).resolves.toBe(text);
  for (const body of [undefined, ""]) {
    await expect(readBody(new Request("http://localhost", { method: "POST", body }), 8192, {})).resolves.toEqual({});
  }
});
