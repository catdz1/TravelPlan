"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/services/api";
import type { Place, Review, PlaceCategory } from "@/types/travel";

export interface PlaceFilters {
  slug?: string;
  keyword?: string;
  category?: PlaceCategory;
  city?: string;
  sort?: "rating" | "price" | "name" | "popular";
}

export function usePlaces(filters: PlaceFilters = {}, enabled = true) {
  const params = new URLSearchParams({
    q: filters.keyword ?? "", category: filters.category ?? "", sort: filters.sort ?? "", city: filters.city ?? "",
  });
  if (filters.slug) params.set("slug", filters.slug);
  return useQuery({
    queryKey: ["catalog", "places", filters], enabled,
    queryFn: () => api<Place[]>("places?" + params),
    retry: false,
  });
}

export function usePlace(id: string) {
  return useQuery({
    queryKey: ["catalog", "detail", id], retry: false,
    queryFn: () => api<{ place: Place; reviews: Review[]; nearby_places: Place[] }>("places/" + encodeURIComponent(id)),
  });
}
