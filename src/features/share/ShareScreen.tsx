"use client";

import { MapPin } from "lucide-react";
import { Loading } from "@/components/layout/Screen";
import { Badge } from "@/components/ui/Badge";
import { useTripState } from "@/hooks/useTripState";
import { ShareLink } from "@/features/share/ShareLink";
import { TripMembers } from "./TripMembers";
import { ExportPanel } from "@/features/share/ExportPanel";

export default function Page() {
  const { data } = useTripState();
  if (!data) return <Loading />;
  return <div className="workspace-shell py-5 print:max-w-none print:p-0">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
      <div className="min-w-0 space-y-1">
        <p className="flex items-center gap-1.5 text-xs font-semibold wrap-anywhere text-primary"><MapPin size={16} className="shrink-0"/>{data.trip.title} · {data.days.length} ngày</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-2xl font-bold sm:text-[26px]">Chia sẻ &amp; Cộng tác</h1>
          <Badge tone="success">Đã lưu trên máy chủ</Badge>
        </div>
        <p className="text-[13px] text-muted">Quản lý quyền truy cập, mời bạn đồng hành và xuất lịch trình chuyến đi.</p>
      </div>
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-[7fr_5fr] print:block">
      <div className="min-w-0 space-y-4 print:hidden">
        <ShareLink trip={data.trip} />
        <TripMembers data={data} />
      </div>
      <ExportPanel data={data} />
    </div>
  </div>;
}
