import { expect, test } from "vitest";
import { canonicalExpenseKey, type ExpenseInput } from "@/lib/expense-request";
import { payloadHash } from "@/server/services/finance";
import { createExpense } from "@/lib/validation/collab";

const local: ExpenseInput = {
  description: "  Bữa trưa ", date: "2027-01-01", category: "Ăn uống", amount: 90001,
  payer_id: "a", participant_ids: ["c", "b", "b"], status: "paid",
};
const body = {
  description: "Bữa trưa", date: local.date, category: "FOOD", amount: 90001,
  payerMemberId: "a", participantMemberIds: ["b", "c"],
};

test("Khóa và SHA-256 của form và POST không phụ thuộc thứ tự, trùng thành viên hay khoảng trắng", () => {
  expect(canonicalExpenseKey(local)).toBe(canonicalExpenseKey(body));
  expect(payloadHash(local)).toMatch(/^[a-f0-9]{64}$/);
  expect(payloadHash(local)).toBe(payloadHash(body));
  expect(payloadHash(local)).not.toBe(payloadHash({ ...body, amount: 90002 }));
  expect(() => canonicalExpenseKey({ ...body, amount: 1.2 })).toThrow();
});

test("Các mã cũ phải là UUID, có mã hiện tại và không vượt giới hạn", () => {
  const requestId = crypto.randomUUID();
  for (const fields of [{ previousRequestIds: [requestId] }, { requestId, previousRequestIds: ["x"] },
    { requestId, previousRequestIds: Array(33).fill(requestId) }]) {
    expect(createExpense.safeParse({ ...body, ...fields }).success).toBe(false);
  }
});
