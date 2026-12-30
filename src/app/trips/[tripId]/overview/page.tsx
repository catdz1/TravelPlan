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
import { Timeline } from "@/features/overview/Timeline";
import { PackingAndNotes } from "@/features/overview/PackingAndNotes";

export default function Page() {
  const cart = useSearchParams().get("cart");
  const { data, owner, base, id } = useTripState();
  const [dialog, setDialog] = useState<"trip" | "cover" | null>(null);
  if (!data) return <Loading />;
  const { trip, activities } = data;
  const members = acceptedMembers(data.members);
  const { days, destinations, estimatedCost, accepted } = sharePreview(data);
  const { status, daysUntilStart } = tripTiming(trip);
  const { percentUsed, remaining } = budgetKpi(data);
  const label = status === "completed" ? "Đã kết thúc" : status === "ongoing" ? "Đang diễn ra" : `Sắp khởi hành • Còn ${daysUntilStart} ngày`;
  const cards = [
    { title: "Tổng điểm đến", value: destinations + " điểm đến", icon: Map, color: "bg-blue-soft text-primary",
      detail: activities.length + " hoạt động trong " + days.length + " ngày" },
    { title: "Tổng quãng đường", value: formatDistance(trip.estimated_distance_km), icon: Route, color: "bg-mint-soft text-mint", detail: trip.transport_mode },
    { title: "Chi phí dự kiến", value: formatCurrency(estimatedCost), icon: Wallet, color: "bg-amber-soft text-amber",
      detail: accepted ? formatCurrency(Math.round(estimatedCost / accepted)) + " / người" : "Chưa có thành viên" },
  ];
  return <div className="workspace-shell space-y-6 py-6">
    {id && cart && <Link className="primary-link" href={base + "/explore?cart=" + encodeURIComponent(cart)}>Chọn ngày cho địa điểm trong giỏ</Link>}
    <section className="relative isolate flex min-h-72 items-end justify-between gap-5 overflow-hidden rounded-2xl p-6 pt-20">
      <div className="absolute inset-0 -z-20"><SafeImage src={trip.cover_image_url} alt={trip.destination} className="size-full" /></div>
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-text/90 via-text/30 to-transparent" />
      {owner && <div className="absolute top-4 right-4 flex gap-2 text-xs font-semibold [&>button]:flex [&>button]:items-center [&>button]:gap-2 [&>button]:rounded-lg [&>button]:bg-card/95 [&>button]:px-3 [&>button]:py-2">
        <button onClick={() => setDialog("cover")}><Camera size={16} />Đổi ảnh bìa</button>
        <button onClick={() => setDialog("trip")}><Pencil size={16} />Chỉnh sửa</button>
        {id && <DeleteTrip id={id} />}
      </div>}
      <div className="space-y-2 text-card">
        <Badge tone="success"><PlaneTakeoff size={16} />{label}</Badge>
        <h1 className="text-[28px] font-bold wrap-anywhere">{trip.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <CalendarDays size={17} />{formatDate(trip.start_date)} – {formatDate(trip.end_date)}
          <MapPin size={17} className="ml-3" />{trip.destination}
        </div>
      </div>
      <Link href={base + "/share"} className="flex shrink-0 items-center gap-3 rounded-xl bg-card/95 px-4 py-3 hover:bg-card">
        <span className="flex -space-x-2">
          {members.slice(0, 3).map(m => <UserAvatar key={m.id} src={m.avatar_url} name={m.name} className="size-8 ring-2 ring-card" />)}
          {accepted > 3 && <span className="z-10 grid size-8 place-items-center rounded-full bg-blue-soft text-xs font-bold text-primary ring-2 ring-card">+{accepted - 3}</span>}
        </span>
        <span><strong>{accepted} thành viên</strong><span className="block text-xs text-muted">Đã tham gia</span></span>
      </Link>
    </section>
    <div className="grid grid-cols-3 gap-5">
      {cards.map(({ title, value, detail, icon: Icon, color }) => <Card key={title} className="flex items-center justify-between gap-2 p-5">
        <div className="space-y-1 text-muted">{title}
          <p className="text-2xl font-bold text-text tabular-nums">{value}</p><p className="text-xs">{detail}</p>
        </div>
        <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${color}`}><Icon size={20} /></span>
      </Card>)}
    </div>
    <div className="grid items-start gap-5 lg:grid-cols-[7fr_5fr]">
      <Timeline days={days} />
      <div className="space-y-5">
        <PackingAndNotes notes={data.notes} checklist={data.checklist} />
        <Link href={base + "/budget"} className="block rounded-xl bg-primary-soft p-4 text-center font-semibold text-primary">
          Đã dùng {formatPercent(percentUsed)} ngân sách · Còn lại {formatCurrency(remaining)}
        </Link>
      </div>
    </div>
    {dialog === "trip" && <TripDialog trip={trip} onClose={() => setDialog(null)} />}
    {dialog === "cover" && <CoverDialog trip={trip} onClose={() => setDialog(null)} />}
  </div>;
}
