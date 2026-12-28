"use client";

import { useQuery } from "@tanstack/react-query";
import { getPlaces, getPlaceById, getReviews, getNearbyPlaces, type PlaceFilters } from "@/services/placeService";

export function usePlaces(filters: PlaceFilters = {}) {
  return useQuery({
    queryKey: ["places", "list", filters],
    queryFn: () => getPlaces(filters),
    enabled: typeof window !== "undefined",
  });
}

export function usePlace(id: string) {
  return useQuery({
    queryKey: ["places", "detail", id],
    enabled: typeof window !== "undefined",
    queryFn: async () => {
      const [place, reviews, nearby_places] = await Promise.all([getPlaceById(id), getReviews(id), getNearbyPlaces(id)]);
      return { place, reviews, nearby_places };
    },
  });
}
