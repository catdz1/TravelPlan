"use client";

import { useOffline } from "@/hooks/useOffline";
import { feedback } from "@/lib/feedback";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { blocksSyncAfterWrite, budgetStatus, canSync, terminalError, tripKeys } from "@/lib/trip-queries";
import { useIsMutating, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../providers/AuthProvider";
import { api, ApiError, type TripList } from "@/services/api";
import type { TravelState } from "@/types/travel";
import { Loading } from "./Screen";
import { RequireUser, RetryNotice } from "./RequireUser";
import { accountMismatchCode, accountMismatchMessage } from "@/lib/session-identity";

type State = TravelState & { role: "OWNER" | "EDITOR" | "VIEWER" };
const Context = createContext<State | null>(null);

const SyncPauses = createContext<React.Dispatch<React.SetStateAction<number>>>(() => {});
const BudgetStatus = createContext<ReturnType<typeof budgetStatus>>("saved");
export const useBudgetStatus = () => useContext(BudgetStatus);

// Nhiều danh sách có thể giữ xung đột cùng lúc. Chỉ tiếp tục khi tất cả đã được xử lý.
export function useSyncPause(paused: boolean) {
  const setCount = useContext(SyncPauses);
  useEffect(() => {
    if (!paused) return;
    setCount(n => n + 1);
    return () => setCount(n => n - 1);
  }, [paused, setCount]);
}

// Chỉ đọc lại chuyến hiện tại, giữ nguyên form và phiên bản lúc mở.
export function useReloadTrip() {
  const { user } = useAuth();
  const { id } = useWorkspace();
  const client = useQueryClient();
  return () => id && client.refetchQueries({ queryKey: tripKeys.trip(user?.id, id), exact: true });
}

export function useWorkspace() {
  const data = useContext(Context) ?? undefined;
  const id = data?.trip.id;
  const base = id ? "/trips/" + id : "";
  const placeUrl = (key: string) => "/places/" + key + (id ? "?tripId=" + id : "");
  return { data, base, placeUrl, id, viewer: data?.role === "VIEWER", owner: data?.role === "OWNER" };
}

function Loaded({ id, children }: { id: string; children: ReactNode }) {
  const { user, sessionError } = useAuth();
  const client = useQueryClient();
  const offline = useOffline();
  const [pauses, setPauses] = useState(0);
  const paused = pauses > 0;
  const [typing, setTyping] = useState(false);
  const pending = useIsMutating();
  const writes = useMutationState({
    filters: { mutationKey: tripKeys.writes(user?.id, id) },
    select: m => ({ group: m.options.mutationKey?.at(-1), status: m.state.status, error: m.state.error }),
  });
  const budget = budgetStatus(writes.filter(w => w.group === "budget").map(w => w.status));
  const busy = !!pending || paused || typing || budget === "failed" ||
    writes.some(w => blocksSyncAfterWrite(w.error));

  useEffect(() => {
    function focus() {
      setTyping(document.activeElement?.matches("input:not([type=checkbox]), textarea, [contenteditable=true]") ?? false);
    }
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", focus);
    return () => {
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", focus);
    };
  }, []);

  useEffect(() => {
    // Ngăn phản hồi nền đã khởi chạy thay thế ô đang nhập hoặc danh sách đang kéo.
    if ((typing || paused) && !client.isMutating()) {
      void client.cancelQueries({ queryKey: tripKeys.trip(user?.id, id), exact: true });
    }
  }, [client, user?.id, id, typing, paused]);

  const query = useQuery<State>({
    queryKey: tripKeys.trip(user?.id, id),
    queryFn: ({ signal }) => api<State>("trips/" + encodeURIComponent(id), "GET", undefined, AbortSignal.any([signal, AbortSignal.timeout(30000)]), "summary"),
    retry: false, networkMode: "always", staleTime: 15_000, refetchIntervalInBackground: false,
    refetchOnWindowFocus: q => !offline && canSync(busy, q.state.error),
    refetchOnReconnect: q => canSync(busy, q.state.error),
    refetchInterval: q => !offline && q.state.fetchStatus === "idle" && canSync(busy, q.state.error) ? 15_000 : false,
  });
  const status = query.error instanceof ApiError ? query.error.status : undefined;
  useEffect(() => {
    if (status !== 403 && status !== 404) return;
    client.setQueryData<TripList>(tripKeys.trips(user?.id), old => old && ({
      ...old, trips: old.trips.filter(t => t.id !== id), lastTripId: old.lastTripId === id ? null : old.lastTripId,
    }));
  }, [client, user?.id, id, status]);

  if (terminalError(query.error)) {
    if (query.error instanceof ApiError && query.error.code === accountMismatchCode)
      return <p role="alert" className="p-6 text-center">{accountMismatchMessage}</p>;
    if (status === 401) return <p role="alert" className="p-6 text-center">Phiên đã hết hạn. Vui lòng đăng nhập lại.</p>;
    return <section className="space-y-3 p-6 text-center">
      <h1 className="text-xl font-bold">{status === 403 ? "Bạn không còn quyền xem chuyến đi này" : "Không tìm thấy chuyến đi hoặc chuyến đã bị xóa"}</h1>
      <p role="alert">{query.error?.message}</p>
      {status === 404 && <button type="button" className="secondary-link" onClick={() => void query.refetch()}>Thử lại</button>}
      <button type="button" className="primary-link" popoverTarget="trip-picker">Về danh sách chuyến đi</button>
    </section>;
  }
  const notice = !sessionError && query.error && <RetryNotice message={feedback(query.error).message} retry={() => void query.refetch()} />;
  if (!query.data) return notice || <Loading />;
  return <Context.Provider value={query.data}>
    {notice && <div className="fixed inset-x-3 bottom-4 z-40">{notice}</div>}
    <SyncPauses.Provider value={setPauses}>
      <BudgetStatus.Provider value={budget}>{children}</BudgetStatus.Provider>
    </SyncPauses.Provider>
  </Context.Provider>;
}

export function Workspace({ id, children }: { id: string; children: ReactNode }) {
  const { user } = useAuth();
  return <RequireUser><Loaded key={JSON.stringify([user?.id, id])} id={id}>{children}</Loaded></RequireUser>;
}
