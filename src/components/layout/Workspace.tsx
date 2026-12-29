"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../providers/AuthProvider";
import { api } from "@/services/api";
import type { TravelState } from "@/types/travel";
import { Loading } from "./Screen";
import { Failure, RequireUser } from "./RequireUser";

type State = TravelState & { role: "OWNER" | "EDITOR" | "VIEWER" };
const Context = createContext<State | null>(null);

export function useWorkspace() {
  const data = useContext(Context) ?? undefined;
  const id = data?.trip.id;
  const base = id ? "/trips/" + id : "";
  const placeUrl = (key: string) => "/places/" + key + (id ? "?tripId=" + id : "");
  return { data, base, placeUrl, id, viewer: data?.role === "VIEWER", owner: data?.role === "OWNER" };
}

function Loaded({ id, children }: { id: string; children: ReactNode }) {
  const { user } = useAuth();
  const query = useQuery<State>({
    queryKey: ["workspace", user?.id, id],
    queryFn: () => api<State>("trips/" + encodeURIComponent(id)),
    retry: false, staleTime: 15000, refetchOnWindowFocus: true,
  });
  if (query.error) return <Failure message={query.error.message} />;
  if (!query.data) return <Loading />;
  return <Context.Provider value={query.data}>{children}</Context.Provider>;
}

export function Workspace({ id, children }: { id: string; children: ReactNode }) {
  return <RequireUser><Loaded id={id}>{children}</Loaded></RequireUser>;
}
