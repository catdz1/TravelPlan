"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useWorkspace } from "@/components/layout/Workspace";
import { useUiStore } from "@/store/useUiStore";

export const useTripState = useWorkspace;

export function useTravelMutation<T, V>(mutationFn: (value: V) => Promise<T>, after?: () => void, networkMode: "online" | "always" = "online") {
  const client = useQueryClient();
  const { id } = useWorkspace();
  return useMutation({
    mutationFn, networkMode,
    onSuccess: async () => {
      after?.();
      if (id) await Promise.all(["workspace", "trips"].map(key => client.invalidateQueries({ queryKey: [key] })));
    },
    onError: error => useUiStore.getState().toast(error.message, "error"),
  });
}
