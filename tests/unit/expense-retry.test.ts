import { expect, test } from "vitest";
import { canonicalExpenseKey, type ExpenseInput } from "@/lib/expense-request";
import { reconcileCreate, reconcileExpensePatch, type RequestState } from "@/lib/expense-retry";
import type { PendingCreate } from "@/lib/pending-expense-store";

const draft: ExpenseInput = { description: "Vé tàu", amount: 90002, category: "Di chuyển", payer_id: "a",
  participant_ids: ["a", "b"], status: "paid", date: "2027-01-01" };
const saved = { ...draft, id: "e", trip_id: "t", version: 2, description: " Vé tàu ", participant_ids: ["b", "a", "b"] };

test("Chỉ công nhận phiên bản mới có nội dung chuẩn hóa trùng hoàn toàn", () => {
  expect(reconcileExpensePatch(saved, draft, 1)).toBe("resolved");
  expect(reconcileExpensePatch({ ...saved, version: 1 }, draft, 1)).toBe("retry");
  expect(reconcileExpensePatch(undefined, draft, 1)).toBe("deleted");
  expect(reconcileExpensePatch(saved, { ...draft, amount: 90003 }, 1)).toBe("conflict");
  for (const diff of [{ amount: 95000 }, { category: "Lưu trú" as const }, { payer_id: "b" }, { status: "pending" as const },
    { participant_ids: ["a"] }, { date: "2027-01-02" }, { description: "Vé máy bay" }]) {
    expect(reconcileExpensePatch({ ...saved, ...diff }, draft, 1)).toBe("conflict");
  }
});

test("Giữ nội dung mới khi tìm lại yêu cầu cũ, dọn từng mã đã xác định", () => {
  const entry: PendingCreate = { version: 1, phase: "create", draft, canonicalKey: canonicalExpenseKey(draft),
    requestId: "r2", previousRequestIds: ["r1"], updatedAt: 1, outcomeUnknown: true };
  const row: RequestState = { requestId: "r1", status: "CREATED", expenseId: "e", expenseVersion: 2, deleted: false };
  expect(reconcileCreate(entry, [row]).pending).toMatchObject({ phase: "patch", draft,
    patchTarget: { expenseId: "e", expectedVersion: 1 } });
  expect(reconcileCreate(entry, [{ ...row, deleted: true, expenseId: null }])).toMatchObject({
    pending: { draft, requestId: "r2", previousRequestIds: [] }, message: expect.stringContaining("xóa"),
  });
  const old = { ...row, status: "SUPERSEDED" as const, expenseId: null };
  expect(reconcileCreate(entry, [old]).pending?.previousRequestIds).toEqual([]);
  expect(reconcileCreate(entry, [old, { ...old, requestId: "r2" }]).pending).toBeUndefined();
  expect(reconcileCreate(entry, [{ ...row, requestId: "r2", deleted: true }]).pending).toBeUndefined();
  expect(reconcileCreate(entry, []).pending).toEqual(entry);
});
