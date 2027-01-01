"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { canonicalExpenseKey } from "@/lib/expense-request";
import { reconcileCreate, reconcileExpensePatch, type RequestState } from "@/lib/expense-retry";
import { expenseStorageKey, parsePending, pendingSnapshot, readPending, replacePending, subscribePending } from "@/lib/pending-expense-store";
import { tripKeys } from "@/lib/trip-queries";
import { api } from "@/services/api";
import { useUiStore } from "@/store/useUiStore";
import type { TravelState } from "@/types/travel";
import { useTripState } from "./useTripState";

export async function freshExpenses(client: QueryClient, userId: string, tripId: string, signal?: AbortSignal) {
  const queryKey = tripKeys.trip(userId, tripId);
  const state = await api<TravelState>("trips/" + encodeURIComponent(tripId), "GET", undefined, signal ?? AbortSignal.timeout(30_000), "summary");
  signal?.throwIfAborted();
  await client.cancelQueries({ queryKey, exact: true });
  signal?.throwIfAborted();
  client.setQueryData(queryKey, state);
  return state.expenses;
}

export function usePendingExpense() {
  const { id, viewer } = useTripState();
  const userId = useAuth().user?.id;
  const key = viewer ? undefined : expenseStorageKey(userId, id);
  const client = useQueryClient();
  const toast = useUiStore(s => s.toast);
  const raw = useSyncExternalStore(subscribePending, () => pendingSnapshot(key), () => null);
  const draft = useMemo(() => parsePending(raw), [raw]);
  const [checked, setChecked] = useState<string>();

  // Chỉ đối chiếu khi mở màn hình hoặc đổi tài khoản, chuyến. Polling không thay bản nháp.
  useEffect(() => {
    if (!key || !id || !userId) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
    const entry = readPending(key);
    async function recover() {
      if (!entry || !id || !userId) return;
      if (entry.phase === "patch") {
        const { expenseId, expectedVersion } = entry.patchTarget;
        const rows = await freshExpenses(client, userId, id, signal);
        const result = reconcileExpensePatch(rows.find(e => e.id === expenseId), entry.draft, expectedVersion);
        if (result === "resolved") {
          if (canonicalExpenseKey(entry.draft) === entry.canonicalKey && replacePending(key, entry))
            toast("Thay đổi đã được lưu trên máy chủ.");
        } else if (result === "deleted" || result === "conflict") {
          toast(result === "deleted" ? "Khoản chi đã bị xóa. Bản nháp vẫn được giữ." : "Khoản chi đã thay đổi. Hãy kiểm tra bản nháp.", "error");
        }
        return;
      }
      if (entry.sourceDeleted) return;
      const ids = [...entry.previousRequestIds, entry.requestId].filter(Boolean);
      const rows = await api<RequestState[]>("trips/" + encodeURIComponent(id) + "/expense-requests?ids=" + ids.join(","), "GET", undefined, signal);
      signal.throwIfAborted();
      const result = reconcileCreate(entry, rows);
      if (result.pending === entry || !replacePending(key, entry, result.pending)) return;
      if (result.message) toast(result.message);
      if (result.refresh) await client.invalidateQueries({ queryKey: tripKeys.trip(userId, id), exact: true });
    }
    void recover().catch(() => {
      if (!controller.signal.aborted) toast("Chưa thể đối chiếu khoản chi. Bản nháp vẫn được giữ.", "error");
    }).finally(() => {
      if (!controller.signal.aborted) setChecked(key);
    });
    return () => controller.abort();
  }, [client, key, id, userId, toast]);

  return { draft, storageKey: key, checking: !!draft && checked !== key };
}
