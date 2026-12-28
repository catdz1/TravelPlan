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
    <div id="planner" className="mx-auto flex max-w-[1800px] flex-col gap-4 p-3 sm:px-6 lg:h-[calc(100dvh-64px)] lg:min-h-[690px] print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 py-1">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold wrap-anywhere">{trip.title}</h1>
            <Badge tone="success">{status === "completed" ? "Đã kết thúc" : status === "ongoing" ? "Đang diễn ra" : `Sắp khởi hành • Còn ${daysUntilStart} ngày`}</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span className="flex items-center gap-1.5"><CalendarDays size={16} />{formatDate(trip.start_date)} – {formatDate(trip.end_date)}</span>
            <span className="flex items-center gap-1.5"><Users size={16} />{acceptedMembers(members).length} thành viên</span>
            <span className="flex items-center gap-1.5"><MapPin size={16} />Khởi hành từ {trip.departure_city}</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-border bg-card px-4 py-2">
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
