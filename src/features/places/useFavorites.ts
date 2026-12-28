import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSaved } from "@/hooks/useAccount";
import { useWorkspace } from "@/components/layout/Workspace";
import { api } from "@/services/api";
import { updateState } from "@/services/storage";
import { useUiStore } from "@/store/useUiStore";
import type { TravelState } from "@/types/travel";

type WithFavorites = TravelState & { favoritePlaceIds?: string[] };

export function useFavorites(data: WithFavorites | undefined, id: string) {
  const { demo } = useWorkspace();
  const saved = useSaved(!demo);
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: async () => {
      if (demo) {
        updateState((draft: WithFavorites) => {
          const ids = draft.favoritePlaceIds ?? [];
          draft.favoritePlaceIds = ids.includes(id) ? ids.filter(key => key !== id) : [...ids, id];
        });
      } else await api("favorites/" + id, "POST");
    },
    onSuccess: () => client.invalidateQueries({ queryKey: [demo ? "demo" : "favorites"] }),
    onError: error => useUiStore.getState().toast(error.message, "error"),
  });
  return {
    favorite: (demo ? data?.favoritePlaceIds?.includes(id) : saved.data?.some(p => p.id === id)) ?? false,
    toggle: mutation.mutate, pending: mutation.isPending, ready: !!saved.data,
  };
}
