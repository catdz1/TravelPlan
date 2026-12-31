import type { Expense } from "@/types/travel";
import { canonicalExpenseKey, type ExpenseInput } from "./expense-request";
import type { PendingCreate, PendingExpense, PendingPatch } from "./pending-expense-store";

export function reconcileExpensePatch(server: Expense | undefined, draft: ExpenseInput, expectedVersion: number) {
  if (!server) return "deleted";
  if (server.version === expectedVersion) return "retry";
  return server.version > expectedVersion && canonicalExpenseKey(server) === canonicalExpenseKey(draft)
    ? "resolved" : "conflict";
}

export function patchDraft(entry: PendingCreate, expenseId: string): PendingPatch {
  const { draft, canonicalKey, updatedAt } = entry;
  return { version: 1, phase: "patch", draft, canonicalKey, updatedAt: updatedAt + 1,
    outcomeUnknown: false, previousRequestIds: [], patchTarget: { expenseId, expectedVersion: 1 } };
}

export type RequestState = {
  requestId: string;
  status: "CREATED" | "SUPERSEDED" | "UNKNOWN";
  expenseId: string | null;
  expenseVersion: number | null;
  deleted: boolean;
};

export function reconcileCreate(entry: PendingCreate, rows: RequestState[]): {
  pending?: PendingExpense; message?: string; refresh?: boolean;
} {
  const states = new Map(rows.map(row => [row.requestId, row]));
  const current = entry.requestId && states.get(entry.requestId);
  const deleted = "Khoản chi trước đã được tạo rồi bị xóa bởi thành viên trong chuyến.";
  const edited = canonicalExpenseKey(entry.draft) !== entry.canonicalKey;
  const keepDeleted = () => ({
    pending: { ...entry, requestId: null, previousRequestIds: [], sourceDeleted: true as const,
      outcomeUnknown: false, updatedAt: entry.updatedAt + 1 },
    refresh: true, message: deleted + " Nội dung sửa vẫn được giữ trong bản nháp.",
  });
  if (current && current.status === "CREATED") {
    if (edited) {
      if (current.deleted) return keepDeleted();
      if (!current.expenseId) return { pending: entry };
      return { pending: patchDraft(entry, current.expenseId), refresh: true,
        message: "Khoản chi đã được tạo. Bạn còn thay đổi chưa gửi." };
    }
    return { refresh: true, message: current.deleted ? deleted : "Khoản chi đã được lưu trên máy chủ." };
  }
  const older = entry.previousRequestIds.map(id => states.get(id));
  const committed = older.find(row => row?.status === "CREATED" && !row.deleted);
  if (committed?.expenseId) {
    return { pending: patchDraft(entry, committed.expenseId), refresh: true,
      message: "Đã tìm thấy khoản chi trước. Mở lại bản nháp để lưu thay đổi." };
  }
  const requestId = current && current.status === "SUPERSEDED" ? null : entry.requestId;
  const previousRequestIds = entry.previousRequestIds.filter(id => (states.get(id)?.status ?? "UNKNOWN") === "UNKNOWN");
  const message = older.some(row => row?.deleted) ? deleted : undefined;
  if (!requestId && !previousRequestIds.length) {
    if (message && (edited || !entry.requestId)) return keepDeleted();
    return { message, refresh: true };
  }
  if (requestId === entry.requestId && previousRequestIds.length === older.length) return { pending: entry };
  return { pending: { ...entry, requestId, previousRequestIds, updatedAt: entry.updatedAt + 1 }, message };
}
