"use client";

import { tripKeys } from "@/lib/trip-queries";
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
  const limit = 50;
  params.set("limit", String(limit));
  return useQuery({
    queryKey: tripKeys.places(params.toString()), enabled, staleTime: 300_000, retry: false,
    queryFn: async ({ signal }) => {
      // Các bộ lọc giá, thành phố và giỏ dùng chung danh mục, kể cả kết quả sau trang đầu.
      const places: Place[] = [];
      for (let page = 1; ; page++) {
        const rows = await api<Place[]>("places?" + params + "&page=" + page, "GET", undefined, signal);
        places.push(...rows);
        if (rows.length < limit) return places;
      }
    },
  });
}

export function usePlace(id: string) {
  return useQuery({
    queryKey: ["catalog", "detail", id], retry: false,
    queryFn: () => api<{ place: Place; reviews: Review[]; nearby_places: Place[] }>("places/" + encodeURIComponent(id)),
  });
}
