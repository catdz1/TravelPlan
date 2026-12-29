"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { api, type Dashboard } from "@/services/api";
import type { Place } from "@/types/travel";

export function useTrips(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["trips", user?.id], enabled: !!user && enabled, staleTime: 30000, retry: false,
    queryFn: () => api<Dashboard>("trips"),
  });
}

export function useSaved(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["favorites", user?.id], enabled: !!user && enabled, retry: false,
    queryFn: () => api<Place[]>("favorites"),
  });
}
