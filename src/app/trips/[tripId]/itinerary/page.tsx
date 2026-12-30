"use client";

import { CalendarDays, Download, MapPin, Users } from "lucide-react";
import { Loading } from "@/components/layout/Screen";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ExportPanel } from "@/features/share/ExportPanel";
import { Planner } from "@/features/itinerary/Planner";
import { useTripState } from "@/hooks/useTripState";
import { acceptedMembers, estimatedCost, tripTiming } from "@/lib/selectors";
import { formatCurrency, formatDate } from "@/lib/format";
import "./itinerary.css";

export default function Page() {
  const { data } = useTripState();
  if (!data) return <Loading />;
  const { trip, members, activities } = data;
  const { status, daysUntilStart } = tripTiming(trip);
  return <>
    <div id="planner" className="mx-auto flex max-w-[1800px] flex-col gap-3 p-3 text-navy sm:px-6 print:hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 lg:flex-nowrap">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 title={trip.title} className="text-2xl font-bold tracking-tight wrap-anywhere lg:line-clamp-2">{trip.title}</h1>
            <Badge tone="success">{status === "completed" ? "Đã kết thúc" : status === "ongoing" ? "Đang diễn ra" : `Sắp khởi hành • Còn ${daysUntilStart} ngày`}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink">
            <span className="flex items-center gap-1.5"><CalendarDays size={16} />{formatDate(trip.start_date)} – {formatDate(trip.end_date)}</span>
            <span className="flex items-center gap-1.5"><Users size={16} />{acceptedMembers(members).length} thành viên</span>
            <span className="flex min-w-0 items-center gap-1.5"><MapPin size={16} className="shrink-0"/><span className="truncate">Khởi hành từ {trip.departure_city}</span></span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
          <div className="rounded-xl border border-border bg-card px-4 py-1.5">
            <div className="text-xs text-muted">Tổng dự kiến</div>
            <strong className="text-lg text-primary tabular-nums">{formatCurrency(estimatedCost(activities))}</strong>
          </div>
          <Button onClick={() => window.print()}><Download size={17} />Xuất PDF</Button>
        </div>
      </div>
      <Planner data={data} />
    </div>
    <div className="hidden print:block"><ExportPanel data={data} /></div>
  </>;
}
