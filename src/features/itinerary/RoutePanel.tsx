"use client";

import dynamic from "next/dynamic";
import { useTripDistance } from "../overview/useTripDistance";
import { useUiStore } from "@/store/useUiStore";
import { Select } from "@/components/ui/Select";
import { Clock, Map as MapIcon, Route } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { RouteMode, getRoute } from "@/lib/geo";
import { formatDuration, formatDistance } from "@/lib/format";
import type { Activity, Place } from "@/types/travel";

const RouteMap = dynamic(() => import("./RouteMap"), {
  ssr: false, loading: () => <p className="m-auto p-8 text-muted">Đang tải bản đồ…</p>,
});

export type Stop = Activity & Pick<Place, "lat" | "lng">;
export interface RouteMapProps {
  stops: Stop[];
  lines: Awaited<ReturnType<typeof getRoute>>[];
  selected: string | null;
  select: (id: string | null) => void;
}

export function RoutePanel({ items, places, selected, select }: {
  items: Activity[]; places: Place[]; selected: string | null; select: RouteMapProps["select"];
}) {
  const route = useTripDistance([{ items }], places);
  const setMode = useUiStore(s => s.setRouteMode);
  const hasRoute = route.lines.length > 0;
  return <Card className="flex h-[420px] min-h-0 min-w-0 flex-col overflow-hidden lg:h-auto">
    <div className="space-y-2 border-b border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold"><MapIcon size={19} className="text-primary" />Bản đồ lộ trình</h2>
        {hasRoute && !route.pending && <Badge tone={route.isEstimated ? "warning" : "success"}>
          {route.isEstimated ? "Ước lượng (Haversine)" : "Đường bộ (OSRM)"}
        </Badge>}
      </div>
      <div className="flex items-center gap-2 text-xs text-muted">
        <Select aria-label="Phương tiện lộ trình" className="py-1! text-xs text-ink" value={route.mode}
          onChange={e => setMode(e.target.value as RouteMode)}>
          <option value="driving">Ô tô</option><option value="walking">Đi bộ</option>
        </Select>
        {hasRoute && <span role="status" className="min-w-0 text-pretty">{route.description}</span>}
      </div>
      {hasRoute ? <div className="grid grid-cols-2 gap-2 text-[13px] text-ink">
        <p><Route size={16} className="mr-1 inline text-primary"/>{route.skipped ? "Chặng tính được" : "Tổng quãng đường"}<strong className="mt-1 block text-base text-text">{route.pending ? "…" : formatDistance(route.distanceKm)}</strong></p>
        <p><Clock size={16} className="mr-1 inline text-primary"/>Thời gian di chuyển<strong className="mt-1 block text-base text-text">{route.pending ? "…" : formatDuration(route.durationMinutes)}</strong></p>
      </div> : <p className="text-sm text-muted">Cần ít nhất 2 địa điểm có tọa độ liên tiếp để vẽ lộ trình</p>}
      {route.warning && <p className="text-xs font-medium text-amber">{route.warning}</p>}
      {!!route.stops.length && <p className="text-xs text-muted">Tọa độ địa điểm mang tính tham khảo.</p>}
    </div>
    <RouteMap stops={route.stops} lines={route.lines} selected={selected} select={select} />
  </Card>;
}
