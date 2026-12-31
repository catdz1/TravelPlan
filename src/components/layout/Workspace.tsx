"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { budgetStatus, canSync, terminalError, tripKeys } from "@/lib/trip-queries";
import { useIsMutating, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../providers/AuthProvider";
import { api } from "@/services/api";
import type { TravelState } from "@/types/travel";
import { Loading } from "./Screen";
import { Failure, RequireUser } from "./RequireUser";

type State = TravelState & { role: "OWNER" | "EDITOR" | "VIEWER" };
const Context = createContext<State | null>(null);

const PlannerPause = createContext<(paused: boolean) => void>(() => {});
const BudgetStatus = createContext<ReturnType<typeof budgetStatus>>("saved");
export const useBudgetStatus = () => useContext(BudgetStatus);

export function usePlannerPause(paused: boolean) {
  const setPaused = useContext(PlannerPause);
  useEffect(() => {
    setPaused(paused);
    return () => setPaused(false);
  }, [paused, setPaused]);
}

export function useWorkspace() {
  const data = useContext(Context) ?? undefined;
  const id = data?.trip.id;
  const base = id ? "/trips/" + id : "";
  const placeUrl = (key: string) => "/places/" + key + (id ? "?tripId=" + id : "");
  return { data, base, placeUrl, id, viewer: data?.role === "VIEWER", owner: data?.role === "OWNER" };
}

function Loaded({ id, children }: { id: string; children: ReactNode }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [plannerBusy, setPlannerBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const pending = useIsMutating();
  const writes = useMutationState({
    filters: { mutationKey: tripKeys.writes(user?.id, id) },
    select: m => ({ group: m.options.mutationKey?.at(-1), status: m.state.status, error: m.state.error }),
  });
  const budget = budgetStatus(writes.filter(w => w.group === "budget").map(w => w.status));
  const busy = !!pending || plannerBusy || typing || budget === "failed" ||
    writes.some(w => !canSync(false, w.error));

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
    if ((typing || plannerBusy) && !client.isMutating()) {
      void client.cancelQueries({ queryKey: tripKeys.trip(user?.id, id), exact: true });
    }
  }, [client, user?.id, id, typing, plannerBusy]);

  const query = useQuery<State>({
    queryKey: tripKeys.trip(user?.id, id),
    queryFn: ({ signal }) => api<State>("trips/" + encodeURIComponent(id), "GET", undefined, signal),
    retry: false, staleTime: 15_000, refetchIntervalInBackground: false,
    refetchOnWindowFocus: q => canSync(busy, q.state.error),
    refetchOnReconnect: q => canSync(busy, q.state.error),
    refetchInterval: q => canSync(busy, q.state.error) ? 15_000 : false,
  });
  if (query.error && (!query.data || terminalError(query.error))) return <Failure message={query.error.message} />;
  if (!query.data) return <Loading />;
  return <Context.Provider value={query.data}>
    <PlannerPause.Provider value={setPlannerBusy}>
      <BudgetStatus.Provider value={budget}>{children}</BudgetStatus.Provider>
    </PlannerPause.Provider>
  </Context.Provider>;
}

export function Workspace({ id, children }: { id: string; children: ReactNode }) {
  return <RequireUser><Loaded key={id} id={id}>{children}</Loaded></RequireUser>;
}
