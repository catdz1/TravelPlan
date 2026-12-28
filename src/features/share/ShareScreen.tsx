"use client";

import { MapPin } from "lucide-react";
import { Loading } from "@/components/layout/Screen";
import { Badge } from "@/components/ui/Badge";
import { useTripState } from "@/hooks/useTripState";
import { ShareLink } from "@/features/share/ShareLink";
import { TripMembers } from "./TripMembers";
import { Members } from "@/features/share/Members";
import { ExportPanel } from "@/features/share/ExportPanel";

export default function Page() {
  const { data, demo } = useTripState();
  if (!data) return <Loading />;
  return <div className="mx-auto max-w-7xl p-6 print:max-w-none print:p-0">
    <div className="mb-6 flex items-center justify-between print:hidden">
      <div className="space-y-2">
        <Badge><MapPin size={16} />{data.trip.title} · {data.days.length} ngày</Badge>
        <h1 className="text-[28px] font-bold">Chia sẻ &amp; Cộng tác</h1>
        <p className="text-muted">Quản lý quyền truy cập, mời bạn đồng hành và xuất lịch trình chuyến đi.</p>
      </div>
      {demo ? <span title="Đã lưu tự động trên trình duyệt này (localStorage)"><Badge tone="success">● Đã đồng bộ tự động</Badge></span> : <Badge tone="success">Đã lưu trên máy chủ</Badge>}
    </div>
    <div className="grid items-start gap-5 lg:grid-cols-[7fr_5fr] print:block">
      <div className="min-w-0 space-y-5 print:hidden">
        <ShareLink trip={data.trip} />
        {demo ? <Members data={data} /> : <TripMembers data={data} />}
      </div>
      <ExportPanel data={data} />
    </div>
  </div>;
}
