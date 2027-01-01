import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSaved } from "@/hooks/useAccount";
import { api } from "@/services/api";
import { useUiStore } from "@/store/useUiStore";

export function useFavorites(id: string) {
  const saved = useSaved();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => api("favorites/" + id, "POST"),
    onSuccess: () => client.invalidateQueries({ queryKey: ["favorites"] }),
    onError: error => useUiStore.getState().toast(error.message, "error"),
  });
  return {
    favorite: saved.data?.some(p => p.id === id) ?? false,
    error: mutation.error, toggle: mutation.mutate, pending: mutation.isPending,
  };
}
