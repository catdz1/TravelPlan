"use client";

import { useSearchParams } from "next/navigation";
import { DeleteTrip } from "@/features/overview/DeleteTrip";
import Link from "next/link";
import { useState } from "react";
import { CalendarDays, Camera, MapPin, Map, Pencil, PlaneTakeoff, Route, Wallet } from "lucide-react";
import { Loading } from "@/components/layout/Screen";
import { SafeImage } from "@/components/ui/SafeImage";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { useTripState } from "@/hooks/useTripState";
import { acceptedMembers, budgetKpi, sharePreview, tripTiming } from "@/lib/selectors";
import { formatCurrency, formatDate, formatDistance, formatPercent } from "@/lib/format";
import { CoverDialog, TripDialog } from "@/features/overview/TripDialogs";
import { useTripDistance } from "@/features/overview/useTripDistance";
import { Timeline } from "@/features/overview/Timeline";
import { PackingAndNotes } from "@/features/overview/PackingAndNotes";

export default function Page() {
  const cart = useSearchParams().get("cart");
  const { data, owner, base, id } = useTripState();
  const [dialog, setDialog] = useState<"trip" | "cover" | null>(null);
  const preview = data && sharePreview(data);
  const distance = useTripDistance(preview?.days ?? [], data?.places ?? []);
  if (!data || !preview) return <Loading />;
  const { trip, activities } = data;
  const members = acceptedMembers(data.members);
  const { days, destinations, estimatedCost, accepted } = preview;
  const { status, daysUntilStart } = tripTiming(trip);
  const { percentUsed, remaining, level } = budgetKpi(data);
  const label = status === "completed" ? "Đã kết thúc" : status === "ongoing" ? "Đang diễn ra" : `Sắp khởi hành • Còn ${daysUntilStart} ngày`;
  const cards = [
    { title: "Tổng điểm đến", value: destinations + " điểm đến", icon: Map, color: "bg-blue-soft text-primary",
      detail: activities.length + " hoạt động trong " + days.length + " ngày" },
    { title: "Tổng quãng đường", value: distance.pending ? "…" : distance.lines.length ? formatDistance(distance.distanceKm) :
      trip.estimated_distance_km ? formatDistance(trip.estimated_distance_km) : "Chưa đủ điểm", icon: Route, color: "bg-mint-soft text-mint",
      detail: <>
        {distance.lines.length ? <>
          <span className="block">{[distance.pending ? "" : distance.isEstimated ? "Ước tính từ lịch trình" : "Đường bộ theo lịch trình",
            "Tọa độ tham khảo"].filter(Boolean).join(" · ")}</span>
          <span className="block text-pretty">{distance.description}</span>
        </> : trip.estimated_distance_km ? "Khoảng cách tự nhập" : ""}
        {distance.warning && <span className="block font-medium text-amber">{distance.warning}</span>}
      </> },
    { title: "Chi phí dự kiến", value: formatCurrency(estimatedCost), icon: Wallet, color: "bg-amber-soft text-amber",
      detail: accepted ? formatCurrency(Math.round(estimatedCost / accepted)) + " / người" : "Chưa có thành viên" },
  ];
  return <div className="workspace-shell space-y-4 py-5">
    {id && cart && <Link className="primary-link" href={base + "/explore?cart=" + encodeURIComponent(cart)}>Chọn ngày cho địa điểm trong giỏ</Link>}
    <section className="relative isolate flex min-h-52 flex-col items-start justify-end gap-4 overflow-hidden rounded-2xl p-4 sm:flex-row sm:items-end sm:justify-between sm:p-6 sm:pt-16">
      <div className="absolute inset-0 -z-20"><SafeImage src={trip.cover_image_url} alt={trip.destination} className="size-full" /></div>
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-text/90 via-text/45 to-transparent" />
      {owner && <div className="flex flex-wrap justify-end gap-1 self-end text-xs font-semibold max-sm:-mx-2 sm:absolute sm:inset-x-4 sm:top-4 sm:gap-2 [&>button]:flex [&>button]:items-center [&>button]:gap-1.5 [&>button]:rounded-lg [&>button]:bg-card/95 [&>button]:px-2 sm:[&>button]:px-3 [&>button]:py-2">
        <button onClick={() => setDialog("cover")}><Camera size={16} />Đổi ảnh bìa</button>
        <button onClick={() => setDialog("trip")}><Pencil size={16} />Chỉnh sửa</button>
        {id && <DeleteTrip id={id} />}
      </div>}
      <div className="space-y-2 text-card">
        <Badge tone="success"><PlaneTakeoff size={16} />{label}</Badge>
        <h1 className="text-2xl font-bold sm:text-[28px] wrap-anywhere">{trip.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-2"><CalendarDays size={17} />{formatDate(trip.start_date)} – {formatDate(trip.end_date)}</span>
          <span className="flex items-center gap-2 wrap-anywhere sm:ml-3"><MapPin size={17} className="shrink-0" />{trip.destination}</span>
          <span className="wrap-anywhere">· {trip.transport_mode}</span>
        </div>
      </div>
      <Link href={base + "/share"} className="flex shrink-0 items-center gap-3 rounded-xl bg-card/95 px-3 py-2 hover:bg-card">
        <span className="flex -space-x-2">
          {members.slice(0, 3).map(m => <UserAvatar key={m.id} src={m.avatar_url} name={m.name} className="size-8 ring-2 ring-card" />)}
          {accepted > 3 && <span className="z-10 grid size-8 place-items-center rounded-full bg-blue-soft text-xs font-bold text-primary ring-2 ring-card">+{accepted - 3}</span>}
        </span>
        <span><strong>{accepted} thành viên</strong><span className="block text-xs text-muted">Đã tham gia</span></span>
      </Link>
    </section>
    <div className="grid gap-3 md:grid-cols-3 lg:gap-4">
      {cards.map(({ title, value, detail, icon: Icon, color }) => <Card key={title} className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5 sm:py-4">
        <div className="space-y-1 self-start wrap-anywhere text-muted"><p>{title}</p>
          <p className="text-xl font-bold text-text lg:text-2xl tabular-nums">{value}</p><p className="text-xs">{detail}</p>
        </div>
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${color}`}><Icon size={20} /></span>
      </Card>)}
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-[7fr_5fr]">
      <Timeline days={days} />
      <div className="min-w-0 space-y-4">
        <Link href={base + "/budget"} prefetch={false} className="block rounded-2xl border border-border bg-card p-4 hover:border-primary sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
            <span className="flex items-center gap-2 text-base"><Wallet size={18} className="text-primary"/>Ngân sách</span>
            <span className={remaining < 0 ? "text-danger" : "text-primary"}>{remaining < 0 ? "Vượt" : "Còn lại"} {formatCurrency(Math.abs(remaining))}</span>
          </div>
          <div className="my-2.5 h-2 overflow-hidden rounded-full bg-surface-low">
            <div className={`h-full rounded-full ${level === "danger" ? "bg-danger" : level === "warning" ? "bg-amber" : "bg-primary"}`} style={{ width: Math.min(100, percentUsed) + "%" }}/>
          </div>
          <p className="text-xs text-muted">Đã dùng {formatPercent(percentUsed)} ngân sách · Hạn mức {formatCurrency(trip.total_budget)}</p>
        </Link>
        <PackingAndNotes notes={data.notes} checklist={data.checklist} />
      </div>
    </div>
    {dialog === "trip" && <TripDialog trip={trip} onClose={() => setDialog(null)} />}
    {dialog === "cover" && <CoverDialog trip={trip} onClose={() => setDialog(null)} />}
  </div>;
}
