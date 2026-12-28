"use client";

import { useQuery } from "@tanstack/react-query";
import { getPlaces, getPlaceById, getReviews, getNearbyPlaces, type PlaceFilters } from "@/services/placeService";
import { api } from "@/services/api";
import { useWorkspace } from "@/components/layout/Workspace";
import type { Place, Review } from "@/types/travel";

export function usePlaces(filters: PlaceFilters & { city?: string } = {}) {
  const { demo } = useWorkspace();
  const params = new URLSearchParams({
    q: filters.keyword ?? "", category: filters.category ?? "", sort: filters.sort ?? "", city: filters.city ?? "",
  });
  return useQuery({
    queryKey: [demo ? "demo" : "catalog", "places", filters],
    queryFn: () => demo ? getPlaces(filters) : api<Place[]>("places?" + params),
    retry: false,
  });
}

export function usePlace(id: string) {
  const { demo } = useWorkspace();
  return useQuery({
    queryKey: [demo ? "demo" : "catalog", "detail", id], retry: false,
    queryFn: async () => {
      if (!demo) return api<{ place: Place; reviews: Review[]; nearby_places: Place[] }>("places/" + encodeURIComponent(id));
      const [place, reviews, nearby_places] = await Promise.all([getPlaceById(id), getReviews(id), getNearbyPlaces(id)]);
      return { place, reviews, nearby_places };
    },
  });
}
