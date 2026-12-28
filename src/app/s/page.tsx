"use client";

import Link from "next/link";
import { Printer, MapPin, Clock } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type { PublicItinerary } from "@/lib/public-itinerary";
import { formatDate, formatDuration } from "@/lib/format";
import { slug } from "@/lib/validation/trip";
import { SafeImage } from "@/components/ui/SafeImage";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { api } from "@/services/api";

export default function SharedItinerary() {
  const { data, error, isFetching } = useQuery({
    queryKey: ["public-itinerary"], staleTime: 0, retry: false, gcTime: 0, refetchOnWindowFocus: true,
    queryFn: () => api<PublicItinerary>("public/share/" + encodeURIComponent(location.pathname.split("/")[2] || "invalid")),
  });
  if (error) return <div className="site text-center">
    <h1 className="text-2xl font-bold">Không tìm thấy lịch trình</h1>
    <p>Liên kết không hợp lệ hoặc đã ngừng chia sẻ.</p>
    <div className="flex justify-center gap-4"><Link href="/" className="secondary-link">Về trang chủ</Link>
      <Link className="primary-link" href="/explore">Khám phá</Link></div>
  </div>;
  if (!data || isFetching) return <p role="status" className="site">Đang tải lịch trình…</p>;
  return <div className="site max-w-5xl! print:p-0">
    <SafeImage src={data.coverImageUrl} alt={data.destination} className="h-64 rounded-2xl print:hidden"/>
    <div className="flex items-center justify-between gap-4">
      <div><h1 className="text-[28px] font-bold wrap-anywhere">{data.title}</h1>
        <p className="mt-3 flex items-center gap-2 text-muted"><MapPin size={17}/>{data.destination} · {formatDate(data.startDate)} – {formatDate(data.endDate)}</p>
      </div>
      <Button className="shrink-0 print:hidden" onClick={() => window.print()}><Printer size={16}/>In / Lưu PDF</Button>
    </div>
    {data.days.map(day => <Card key={day.dayNumber} className="divide-y divide-border px-6 print:break-inside-avoid">
      <h2 className="py-4 text-lg font-semibold">Ngày {day.dayNumber} · {formatDate(day.date)} · {day.title}</h2>
      {day.activities.map((item, index) => <div key={index} className="flex items-center gap-5 py-4">
        <strong className="text-primary">{item.startTime}</strong><span className="flex-1 wrap-anywhere">{item.title}</span>
        <span className="flex items-center gap-2 text-muted"><Clock size={16}/>{formatDuration(item.durationMinutes)}</span>
      </div>)}
      {!day.activities.length && <p className="py-4 text-muted">Chưa có hoạt động.</p>}
    </Card>)}
    <Link className="primary-link print:hidden" href={"/trips/new?template=" + slug}>Lên kế hoạch chuyến đi riêng của bạn</Link>
  </div>;
}
