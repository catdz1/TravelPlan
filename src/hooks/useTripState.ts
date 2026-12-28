"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { getTripState } from "@/services/tripService";
import { useUiStore } from "@/store/useUiStore";

const tripKey = ["travelplan"] as const;
const subscribe = () => () => {};
const mounted = () => true;
const server = () => false;

export function useTripState() {
  // Header và nội dung có thể hydrate ở hai thời điểm khác nhau dù dùng chung cache.
  const ready = useSyncExternalStore(subscribe, mounted, server);
  const query = useQuery({ queryKey: tripKey, queryFn: getTripState, enabled: ready });
  return { ...query, data: ready ? query.data : undefined };
}

export function useTravelMutation<T, V>(mutationFn: (value: V) => Promise<T>, after?: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async () => {
      after?.();
      await Promise.all([tripKey, ["places"]].map(queryKey => client.invalidateQueries({ queryKey })));
    },
    onError: error => useUiStore.getState().toast(error.message, "error"),
  });
}
