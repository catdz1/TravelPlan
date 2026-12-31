import { beforeEach, expect, test, vi } from "vitest";
import { canonicalExpenseKey, type ExpenseInput } from "@/lib/expense-request";
import { afterCreateError, expenseStorageKey, parsePending, readPending, replacePending,
  type PendingCreate } from "@/lib/pending-expense-store";

const draft: ExpenseInput = { date: "2027-01-01", description: "Vé tàu", category: "Di chuyển", amount: 90001,
  payer_id: "a", participant_ids: ["a", "b"], status: "paid" };
const pending: PendingCreate = { version: 1, draft, canonicalKey: canonicalExpenseKey(draft), phase: "create",
  requestId: crypto.randomUUID(), previousRequestIds: [crypto.randomUUID()], outcomeUnknown: true, updatedAt: 1 };
const key = expenseStorageKey("user", "trip")!;
const data = new Map<string, string>();

beforeEach(() => {
  data.clear();
  vi.stubGlobal("window", { localStorage: {
    getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  } });
});

test("Lưu theo cả tài khoản và chuyến, đọc lại sau khi tạo lại module", async () => {
  expect(expenseStorageKey(undefined, "trip")).toBeUndefined();
  expect(expenseStorageKey("user", "")).toBeUndefined();
  expect(replacePending(undefined, undefined, pending)).toBe(false);
  expect(data.size).toBe(0);
  expect(replacePending(key, undefined, pending)).toBe(true);
  expect(readPending(expenseStorageKey("other", "trip"))).toBeUndefined();
  expect(readPending(expenseStorageKey("user", "other"))).toBeUndefined();
  vi.resetModules();
  const store = await import("@/lib/pending-expense-store");
  expect(store.readPending(key)).toEqual(pending);
});

test("Bỏ qua JSON hỏng, sai phiên bản, mục trùng và phiên bản PATCH bị nâng", () => {
  for (const value of ["{", "null", ...[{ version: 2 }, { requestId: "a" },
    { previousRequestIds: [pending.requestId] }, { previousRequestIds: [...pending.previousRequestIds, ...pending.previousRequestIds] },
    { phase: "patch", patchTarget: { expenseId: "e", expectedVersion: 2 } },
  ].map(fields => JSON.stringify({ ...pending, ...fields }))]) expect(parsePending(value)).toBeUndefined();
});

test("Bộ nhớ tạm hoạt động khi trình duyệt chặn storage hoặc hết dung lượng", () => {
  const fail = () => { throw new Error("blocked"); };
  for (const [i, fake] of [{ get localStorage() { return fail(); } },
    { localStorage: { getItem: () => null, setItem: fail, removeItem: fail } }].entries()) {
    vi.stubGlobal("window", fake);
    const id = expenseStorageKey("blocked", String(i));
    expect(replacePending(id, undefined, pending)).toBe(true);
    expect(readPending(id)).toEqual(pending);
    expect(replacePending(id, pending)).toBe(true);
    expect(readPending(id)).toBeUndefined();
  }
});

test("Chỉ bỏ mã vừa bị từ chối, giữ mã cũ và giữ toàn bộ sau 401 hoặc lỗi máy chủ", () => {
  replacePending(key, undefined, pending);
  for (const code of [401, 408, 500, 502]) expect(afterCreateError(pending, code)).toEqual(pending);
  for (const code of [400, 403, 404, 422]) {
    const next = afterCreateError(pending, code);
    expect(next?.requestId).toBeNull();
    expect(next?.previousRequestIds).toEqual(pending.previousRequestIds);
  }
  const next = afterCreateError(pending, 400);
  replacePending(key, pending, next);
  expect(replacePending(key, pending)).toBe(false);
  expect(readPending(key)).toEqual(next);
  expect(afterCreateError({ ...pending, previousRequestIds: [] }, 409, "IDEMPOTENCY_CONFLICT")).toBeUndefined();
});

test("Đọc bản v1 cũ có thay đổi chưa gửi, chỉ cho phép bỏ hết mã khi khoản gốc đã xóa", () => {
  const legacy = { ...pending, draft: { ...draft, amount: 120000 } };
  expect(parsePending(JSON.stringify(legacy))).toEqual(legacy);
  const detached = { ...legacy, requestId: null, previousRequestIds: [], outcomeUnknown: false };
  expect(parsePending(JSON.stringify(detached))).toBeUndefined();
  expect(parsePending(JSON.stringify({ ...detached, sourceDeleted: true }))?.draft.amount).toBe(120000);
  expect(parsePending(JSON.stringify({ ...legacy, sourceDeleted: true }))).toBeUndefined();
});
