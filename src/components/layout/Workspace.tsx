"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../providers/AuthProvider";
import { getTripState } from "@/services/tripService";
import { api } from "@/services/api";
import type { TravelState } from "@/types/travel";
import { Loading } from "./Screen";
import { Failure, RequireUser } from "./RequireUser";

type State = TravelState & { role?: "OWNER" | "EDITOR" | "VIEWER" };
const Context = createContext<{ data: State; demo: boolean } | null>(null);

export function useWorkspace() {
  const scope = useContext(Context);
  const demo = scope?.demo ?? false;
  const data = scope?.data;
  const id = demo ? undefined : data?.trip.id;
  const base = demo ? "/demo" : id ? "/trips/" + id : "";
  const placeUrl = (key: string) => "/places/" + key + (demo ? "?mode=demo" : id ? "?tripId=" + id : "");
  return { data, base, placeUrl, demo, id, viewer: data?.role === "VIEWER", owner: demo || data?.role === "OWNER" };
}

function Loaded({ id, children }: { id?: string; children: ReactNode }) {
  const { user } = useAuth();
  const query = useQuery<State>({
    queryKey: id ? ["workspace", user?.id, id] : ["demo"],
    queryFn: () => id ? api<State>("trips/" + encodeURIComponent(id)) : getTripState(),
    retry: false, staleTime: id ? 15000 : Infinity, refetchOnWindowFocus: !!id,
  });
  if (query.error) return <Failure message={query.error.message} />;
  if (!query.data) return <Loading />;
  return <Context.Provider value={{ data: query.data, demo: !id }}>{children}</Context.Provider>;
}

export function Workspace({ id, children }: { id?: string; children: ReactNode }) {
  return id ? <RequireUser><Loaded id={id}>{children}</Loaded></RequireUser> : <Loaded>{children}</Loaded>;
}
