"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { refreshTrip, tripKeys, type Change } from "@/lib/trip-queries";
import { useWorkspace } from "@/components/layout/Workspace";
import { ApiError } from "@/services/api";
import { useUiStore } from "@/store/useUiStore";

export const useTripState = useWorkspace;

export function useTravelMutation<T, V>(mutationFn: (value: V) => Promise<T>, change: Change = "packing", networkMode: "online" | "always" = "online") {
  const client = useQueryClient();
  const { user } = useAuth();
  const { id } = useWorkspace();
  return useMutation({
    mutationFn, networkMode, gcTime: 0,
    mutationKey: [...tripKeys.writes(user?.id, id), change],
    onSuccess: async () => {
      if (id) await refreshTrip(client, user?.id, id, change);
    },
    onError: error => useUiStore.getState().toast(change === "packing" && !(error instanceof ApiError)
      ? "Không nhận được phản hồi. Vui lòng kiểm tra kết nối." : error.message, "error"),
  });
}
