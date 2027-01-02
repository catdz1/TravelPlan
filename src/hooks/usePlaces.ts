"use client";

import { tripKeys } from "@/lib/trip-queries";
import { useEffect, useState } from "react";
import { type InfiniteData, useQueryClient, infiniteQueryOptions, useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { api } from "@/services/api";
import type { Place, PlaceDetails, Review, PlaceCategory } from "@/types/travel";

export interface PlaceFilters {
  slug?: string;
  keyword?: string;
  category?: PlaceCategory;
  city?: string;
  sort?: "rating" | "price" | "name" | "popular" | "duration" | "distance";
  lat?: number;
  lng?: number;
  price?: number;
  savedIds?: string[];
  expenseCategory?: string;
}

type Page = { total?: number; items: Place[]; hasMore: boolean; cities?: string[] };
type Meta = { cities: string[]; categories: PlaceCategory[]; total: number };
const staleTime = 300_000;

export function placePageOptions(filters: PlaceFilters, tripId?: string) {
  const { keyword, savedIds, ...fields } = filters;
  const params = new URLSearchParams({ limit: "24", pageInfo: "1" });
  if (keyword) params.set("q", keyword);
  if (savedIds) params.set("saved", "1");
  for (const [key, value] of Object.entries(fields)) {
    if (value || ((key === "lat" || key === "lng") && value === 0)) params.set(key, String(value));
  }
  const path = tripId ? "trips/" + encodeURIComponent(tripId) + "/suggestions" : "places";
  const url = path + "?" + params;
  return infiniteQueryOptions({
    queryKey: [...tripKeys.places(url), savedIds], staleTime, retry: false,
    initialPageParam: 1,
    queryFn: ({ signal, pageParam }) => api<Page>(url + "&page=" + pageParam, "GET", undefined, signal, "summary"),
    getNextPageParam: (last, pages) => last.hasMore ? pages.length + 1 : undefined,
  });
}

export function usePlaces(filters: PlaceFilters = {}, enabled = true, tripId?: string) {
  const term = filters.keyword?.trim() ?? "";
  const [keyword, setKeyword] = useState(term);
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const waiting = term !== keyword;
  const client = useQueryClient();
  const options = placePageOptions({ ...filters, keyword: term }, tripId);
  const query = useInfiniteQuery({ ...options, enabled: enabled && !waiting });
  // Khi rời bộ lọc chỉ giữ trang đầu, không gia hạn tuổi dữ liệu đã lưu.
  useEffect(() => client.getQueryCache().subscribe(event => {
    if (event.type !== "observerRemoved") return;
    const entry = event.query;
    const [scope, resource, path] = entry.queryKey;
    if (scope !== "catalog" || resource !== "places" || typeof path !== "string" || !path.includes("pageInfo=1") || entry.getObserversCount()) return;
    const data = client.getQueryData<InfiniteData<Page>>(entry.queryKey);
    if (!data || data.pages.length <= 1) return;
    client.setQueryData(entry.queryKey, {
      pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1),
    }, { updatedAt: entry.state.dataUpdatedAt });
  }), [client]);
  return { ...query, isPending: waiting || query.isPending, total: query.data?.pages[0].total,
    data: waiting ? undefined : query.data?.pages.flatMap(p => p.items), cities: query.data?.pages[0].cities ?? [] };
}

export function usePlacesMeta() {
  return useQuery({
    queryKey: ["catalog", "meta"], staleTime,
    queryFn: ({ signal }) => api<Meta>("places/meta", "GET", undefined, signal),
  });
}

export function useCartPlaces(ids: string[]) {
  const queries = Array.from({ length: Math.ceil(ids.length / 50) }, (_, i) => {
    const path = "places?ids=" + ids.slice(i * 50, i * 50 + 50).map(encodeURIComponent).join(",");
    return {
      queryKey: tripKeys.places(path), staleTime,
      queryFn: ({ signal }: { signal: AbortSignal }) => api<Place[]>(path, "GET", undefined, signal, "summary"),
    };
  });
  const results = useQueries({ queries });
  return {
    data: results.flatMap(q => q.data ?? []),
    loading: results.some(q => q.isPending),
    retry: () => results.forEach(q => { if (q.error) void q.refetch(); }),
    error: results.find(q => q.error)?.error,
  };
}

export function usePlace(id: string) {
  return useQuery({
    queryKey: ["catalog", "detail", id], retry: false,
    queryFn: () => api<{ place: Place & PlaceDetails; reviews: Review[]; nearby_places: Place[] }>("places/" + encodeURIComponent(id)),
  });
}
