"use client";

import { tripKeys } from "@/lib/trip-queries";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { api, type TripList } from "@/services/api";
import type { Place } from "@/types/travel";

export function useTrips(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: tripKeys.trips(user?.id), enabled: !!user && enabled, staleTime: 30000, retry: false,
    queryFn: () => api<TripList>("trips"),
  });
}

// Chỉ ghi khi điều hướng thực sự, không ghi từ prefetch hoặc lần tải lại dữ liệu nền.
export function useRememberTrip(tripId?: string) {
  const { user } = useAuth();
  const userId = user?.id;
  const client = useQueryClient();
  const { mutate } = useMutation({
    scope: { id: "visit-" + userId },
    mutationFn: (id: string) => api("trips/" + encodeURIComponent(id) + "/visit", "PUT"),
    onError: () => client.invalidateQueries({ queryKey: tripKeys.trips(userId) }),
  });
  useEffect(() => {
    if (!userId || !tripId) return;
    const key = tripKeys.trips(userId);
    const data = client.getQueryData<TripList>(key);
    if (!data || data.lastTripId === tripId) return;
    client.setQueryData<TripList>(key, { ...data, lastTripId: tripId });
    mutate(tripId);
  }, [client, userId, tripId, mutate]);
}

export function useSaved(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["favorites", user?.id], enabled: !!user && enabled, retry: false,
    queryFn: () => api<Place[]>("favorites"),
  });
}
