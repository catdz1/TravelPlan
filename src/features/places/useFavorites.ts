import { useTravelMutation } from "@/hooks/useTripState";
import { updateState } from "@/services/storage";
import type { TravelState } from "@/types/travel";

// Phần mở rộng cục bộ trong cùng khóa lưu trữ, không thêm trường vào Place.
type WithFavorites = TravelState & { favoritePlaceIds?: string[] };

export function useFavorites(data: WithFavorites, id: string) {
  const mutation = useTravelMutation(async () => updateState((draft: WithFavorites) => {
    const ids = draft.favoritePlaceIds ?? [];
    draft.favoritePlaceIds = ids.includes(id) ? ids.filter(key => key !== id) : [...ids, id];
  }));
  return { favorite: data.favoritePlaceIds?.includes(id) ?? false, toggle: () => mutation.mutate() };
}
