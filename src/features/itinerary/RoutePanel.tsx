"use client";

import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { Map as MapIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { estimateRoute, getRoute } from "@/lib/geo";
import { formatDuration, formatDistance } from "@/lib/format";
import type { Activity, Place } from "@/types/travel";

const RouteMap = dynamic(() => import("./RouteMap"), {
  ssr: false, loading: () => <p className="m-auto p-8 text-muted">Đang tải bản đồ…</p>,
});

export type Stop = Activity & Pick<Place, "lat" | "lng">;
export interface RouteMapProps {
  stops: Stop[];
  route: Awaited<ReturnType<typeof getRoute>>;
  selected: string | null;
  select: (id: string | null) => void;
}

export function RoutePanel({ items, places, selected, select }: {
  items: Activity[]; places: Place[]; selected: string | null; select: RouteMapProps["select"];
}) {
  const stops = items.flatMap(item => {
    const place = places.find(p => p.id === item.place_id);
    return place ? [{ ...item, lng: place.lng, lat: place.lat }] : [];
  });
  const points = stops.map(({ lng, lat }) => ({ lng, lat }));
  const { data } = useQuery({
    queryKey: ["route", points],
    enabled: points.length > 1,
    networkMode: "always",
    staleTime: 60000,
    queryFn: async ({ signal }) => {
      await new Promise<void>(resolve => {
        const timer = window.setTimeout(resolve, 300);
        signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
      });
      signal.throwIfAborted();
      return navigator.onLine ? getRoute(points, signal) : estimateRoute(points);
    },
  });
  const route = data ?? estimateRoute(points);
  return <Card className="flex h-[480px] min-w-0 flex-col overflow-hidden md:col-span-2 lg:sticky lg:top-20 lg:col-span-1 lg:h-full">
    <div className="space-y-3 border-b border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold"><MapIcon size={19} className="text-primary" />Bản đồ lộ trình</h2>
        {stops.length > 1 && <Badge tone={route.isEstimated ? "warning" : "success"}>
          {route.isEstimated ? "Ước lượng (Haversine)" : "Đường bộ (OSRM)"}
        </Badge>}
      </div>
      {stops.length > 1 ? <div className="grid grid-cols-2 gap-2 text-xs text-muted">
        <p>Tổng quãng đường<strong className="mt-1 block text-base text-text">{formatDistance(route.distanceKm)}</strong></p>
        <p>Thời gian di chuyển<strong className="mt-1 block text-base text-text">{formatDuration(route.durationMinutes)}</strong></p>
      </div> : <p className="text-sm text-muted">Cần ít nhất 2 địa điểm có tọa độ để vẽ lộ trình</p>}
    </div>
    <RouteMap stops={stops} route={route} selected={selected} select={select} />
  </Card>;
}
