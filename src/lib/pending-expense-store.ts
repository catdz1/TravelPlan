import { z } from "zod";
import { activityCategories, toExpenseCategory } from "./category-theme";
import { MAX_PREVIOUS_REQUESTS } from "./expense-request";
import { amountSchema } from "./validation/collab";
import { idSchema } from "./validation/trip";

const fields = {
  version: z.literal(1),
  draft: z.object({
    date: z.iso.date(), category: z.enum(activityCategories.map(toExpenseCategory)),
    amount: amountSchema, description: z.string().trim().min(1).max(500),
    payer_id: idSchema, status: z.enum(["paid", "pending"]), participant_ids: z.array(idSchema).min(1),
  }),
  // Khóa của lần gửi gần nhất. Sửa form chỉ cập nhật draft, kể cả với bản ghi v1 cũ.
  canonicalKey: z.string().min(1),
  previousRequestIds: z.array(z.uuid()).max(MAX_PREVIOUS_REQUESTS),
  outcomeUnknown: z.boolean(),
  updatedAt: z.int().nonnegative(),
};

const record = z.discriminatedUnion("phase", [
  // Khi mã hiện tại bị từ chối, các mã cũ vẫn có thể chưa rõ kết quả.
  z.object({ ...fields, phase: z.literal("create"), requestId: z.uuid().nullable(), sourceDeleted: z.literal(true).optional() }),
  z.object({ ...fields, phase: z.literal("patch"), patchTarget: z.object({
    expenseId: idSchema, expectedVersion: z.literal(1),
  }) }),
]).refine(value => {
  const ids = value.previousRequestIds;
  if (new Set(ids).size !== ids.length) return false;
  if (value.phase === "patch") return true;
  if (value.sourceDeleted) return !value.requestId && !ids.length && !value.outcomeUnknown;
  return value.requestId ? !ids.includes(value.requestId) : ids.length > 0;
});

export type PendingExpense = z.infer<typeof record>;
export type PendingCreate = Extract<PendingExpense, { phase: "create" }>;
export type PendingPatch = Extract<PendingExpense, { phase: "patch" }>;

export function expenseStorageKey(userId?: string, tripId?: string) {
  if (userId && tripId) return "travelplan:pending-expense:" + encodeURIComponent(userId) + ":" + encodeURIComponent(tripId);
}

// Nếu ghi thất bại, không để bản cũ trên đĩa che mất thay đổi trong phiên này.
const fallback = new Map<string, string | null>();
const listeners = new Set<() => void>();

export function subscribePending(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function pendingSnapshot(key?: string) {
  if (!key || typeof window === "undefined") return null;
  if (fallback.has(key)) return fallback.get(key) ?? null;
  try { return window.localStorage.getItem(key); }
  catch { return null; }
}

export function parsePending(raw: string | null) {
  if (!raw) return;
  try { return record.safeParse(JSON.parse(raw)).data; }
  catch { return; }
}

export function readPending(key?: string) {
  return parsePending(pendingSnapshot(key));
}

// Phản hồi đến muộn không được xóa nháp mới hơn từ tab khác.
export function replacePending(key: string | undefined, expected: PendingExpense | undefined, next?: PendingExpense) {
  if (!key || typeof window === "undefined") return false;
  const current = readPending(key);
  const snapshot = expected && parsePending(JSON.stringify(expected));
  if (JSON.stringify(current) !== JSON.stringify(snapshot)) return false;
  const raw = next ? JSON.stringify(next) : null;
  try {
    if (raw === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, raw);
    fallback.delete(key);
  } catch {
    fallback.set(key, raw);
  }
  listeners.forEach(listener => listener());
  return true;
}

export function replaceExpenseSession(key: string | undefined, session: { current?: PendingExpense }, next?: PendingExpense) {
  if (!replacePending(key, session.current, next)) return false;
  session.current = next;
  return true;
}

export function nextTimestamp(previous?: PendingExpense) {
  return Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1);
}

export function afterCreateError(entry: PendingCreate, status: number, code?: string): PendingCreate | undefined {
  const rejected = status === 409 && ["IDEMPOTENCY_CONFLICT", "REQUEST_SUPERSEDED", "EXPENSE_DELETED"].includes(code ?? "");
  if (!rejected && ![400, 403, 404, 422].includes(status)) return entry;
  if (!entry.previousRequestIds.length) return;
  return { ...entry, requestId: null, outcomeUnknown: false, updatedAt: nextTimestamp(entry) };
}
