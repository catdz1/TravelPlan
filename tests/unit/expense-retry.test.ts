import { expect, test, vi } from "vitest";
import { canonicalExpenseKey, type ExpenseInput } from "@/lib/expense-request";
import { reconcileCreate, reconcileExpensePatch, type RequestState } from "@/lib/expense-retry";
import { readPending, replaceExpenseSession, type PendingCreate } from "@/lib/pending-expense-store";

const draft: ExpenseInput = { description: "Vé tàu", amount: 90002, category: "Di chuyển", payer_id: "a",
  participant_ids: ["a", "b"], status: "paid", date: "2027-01-01" };
const saved = { ...draft, id: "e", trip_id: "t", version: 2, description: " Vé tàu ", participant_ids: ["b", "a", "b"] };

test("Hai form tạo mới không thể cùng nhận cùng bản nháp khoản chi", () => {
  const values = new Map<string, string>();
  vi.stubGlobal("window", { localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  } });
  try {
    const first = {}, second = {};
    const entry: PendingCreate = { version: 1, phase: "create", draft, canonicalKey: canonicalExpenseKey(draft),
      requestId: crypto.randomUUID(), previousRequestIds: [], updatedAt: 1, outcomeUnknown: true };
    const other = { ...entry, requestId: crypto.randomUUID(), draft: { ...draft, amount: 250000 } };
    expect(replaceExpenseSession("key", first, entry)).toBe(true);
    expect(replaceExpenseSession("key", second, other)).toBe(false);
    expect(readPending("key")).toEqual(entry);
    expect(replaceExpenseSession("key", first)).toBe(true);
    expect(replaceExpenseSession("key", second, other)).toBe(true);
    expect(readPending("key")).toEqual(other);
  } finally {
    vi.unstubAllGlobals();
  }
});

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

for (const deleted of [false, true]) test("POST đã ghi, giữ 120.000 đ chưa gửi khi tải lại, deleted=" + deleted, () => {
  const submitted = { ...draft, amount: 100000 };
  const entry: PendingCreate = { version: 1, phase: "create", draft: { ...draft, amount: 120000 },
    canonicalKey: canonicalExpenseKey(submitted), requestId: "r1", previousRequestIds: [], updatedAt: 1, outcomeUnknown: true };
  const rows: RequestState[] = [{ requestId: "r1", status: "CREATED", deleted,
    expenseId: deleted ? null : "e", expenseVersion: deleted ? null : 2 }];
  const result = reconcileCreate(entry, rows);
  expect(result.pending?.draft.amount).toBe(120000);
  expect(result.refresh).toBe(true);
  if (deleted) {
    expect(result.pending).toMatchObject({ requestId: null, previousRequestIds: [], outcomeUnknown: false });
    expect(result.message).toContain("xóa");
  } else expect(result.pending).toMatchObject({ phase: "patch", patchTarget: { expenseId: "e", expectedVersion: 1 } });
  const unchanged = reconcileCreate({ ...entry, draft: submitted }, rows);
  expect(unchanged.pending).toBeUndefined();
  expect(unchanged.refresh).toBe(true);
});
