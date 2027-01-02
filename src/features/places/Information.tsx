"use client";

import dynamic from "next/dynamic";
import { useNearViewport } from "@/hooks/useNearViewport";
import {
  Camera, Castle, Clock, Compass, ExternalLink, Fish, Flame, Footprints, Lamp, Landmark,
  Leaf, MapPin, Mountain, Package, Shield, ShoppingBag, Sparkles, Star, Sunrise, Ticket,
  Timer, Users, Utensils, Wallet, Waves, Wind, type LucideIcon,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SafeImage } from "@/components/ui/SafeImage";
import { categoryColor } from "@/lib/category-theme";
import { Provenance } from "./Provenance";
import { ticketLabel, reviewLabel } from "@/lib/place-info";
import { formatDate } from "@/lib/format";
import type { Place, PlaceDetails, Review } from "@/types/travel";

const PlaceMap = dynamic(() => import("./PlaceMap"), {
  ssr: false, loading: () => <div className="grid h-64 place-items-center bg-primary-soft">Đang tải bản đồ…</div>,
});
const icons = new Map<string, LucideIcon>(Object.entries({
  waves: Waves, sunrise: Sunrise, utensils: Utensils, shield: Shield, fish: Fish, users: Users,
  wind: Wind, clock: Clock, flame: Flame, camera: Camera, footprints: Footprints, wallet: Wallet,
  sparkles: Sparkles, mountain: Mountain, castle: Castle, ticket: Ticket, "map-pin": MapPin,
  landmark: Landmark, compass: Compass, leaf: Leaf, lamp: Lamp, "shopping-bag": ShoppingBag, package: Package,
}));

export function Information({ place, reviews }: { place: Place & PlaceDetails; reviews: Review[] }) {
  const { lat, lng } = place;
  const { ref: mapRef, ready: showMap } = useNearViewport<HTMLDivElement>();
  const real = reviews.filter(r => !r.isSample);
  const summary = real.length
    ? reviewLabel(Math.round(real.reduce((sum, r) => sum + r.rating, 0) * 10 / real.length) / 10, real.length)
    : place.dataStatus === "VERIFIED" || place.dataStatus === "REFERENCE"
      ? reviewLabel(place.rating, place.review_count) : "Chưa có đánh giá";
  const facts = [
    [Clock, "Giờ mở cửa", place.open_hours || "Chưa có dữ liệu"],
    [Timer, "Thời gian gợi ý", place.suggested_duration],
    [Ticket, "Giá vé tham khảo", ticketLabel(place.ticket_price)],
  ] as const;
  return <div className="min-w-0 space-y-6">
    <Card className="space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{place.category}</Badge>
        <span className="inline-flex items-center gap-1 text-muted"><MapPin size={16} />{place.city}</span>
        <Provenance place={place} />
      </div>
      <h1 className="text-[28px] font-bold">{place.name}</h1>
      <div className="grid gap-4 md:grid-cols-3 border-t border-border pt-5">
        {facts.map(([Icon, label, value]) => <div key={label} className="flex gap-3">
          <span className="h-fit rounded-lg bg-primary-soft p-2 text-primary"><Icon size={19} /></span>
          <div><p className="mb-1 text-xs text-muted">{label}</p><strong>{value}</strong></div>
        </div>)}
      </div>
    </Card>
    <Card className="space-y-5 p-6">
      <h2 className="text-lg font-semibold">Giới thiệu &amp; Điểm nổi bật</h2>
      <p className="leading-7 text-muted">{place.description}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {place.highlights.map(h => {
          const Icon = icons.get(h.icon) ?? Compass;
          return <div key={h.title} className="flex gap-3 rounded-xl bg-canvas p-4">
            <Icon className="mt-0.5 shrink-0 text-primary" size={19} />
            <div><strong>{h.title}</strong><p className="mt-1 text-xs leading-5 text-muted">{h.desc}</p></div>
          </div>;
        })}
      </div>
    </Card>
    <Card className="space-y-4 p-6">
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Vị trí trên bản đồ</h2>{place.distance_from_center && <Badge>{place.distance_from_center}</Badge>}</div>
      <div ref={mapRef} className="h-64 rounded-xl bg-primary-soft">
        {showMap && <PlaceMap lat={lat} lng={lng} color={categoryColor(place.expense_category)} />}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-muted">
        <MapPin className="shrink-0" size={17} /><span>{place.full_address}</span>
        <a href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`} target="_blank" rel="noopener noreferrer"
          className="ml-auto flex shrink-0 items-center gap-2 font-semibold text-primary">Mở bản đồ lớn<ExternalLink size={16} /></a>
      </div>
    </Card>
    <Card className="divide-y divide-border px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 py-5">
        <h2 className="text-lg font-semibold">Đánh giá từ du khách</h2>
        <span className="text-sm text-muted">{summary}</span>
      </div>
      {reviews.map(r => <article key={r.id} className="flex gap-3 py-5">
        <SafeImage src={r.user_avatar.endsWith("reviewer-3.jpg") ? "/images/avatars/thao-vy.jpg" : r.user_avatar} alt={r.user_name} className="size-10 shrink-0 rounded-full" />
        <div className="flex-1">
          {r.isSample && <Badge tone="warning">Đánh giá mẫu (minh họa)</Badge>}
          <div className="flex flex-wrap items-center gap-3">
            <strong>{r.user_name}</strong><time className="text-xs text-muted">{formatDate(r.date)}</time>
            <span className="ml-auto flex text-amber" aria-label={r.rating + " sao"}>
              {Array.from({ length: r.rating }, (_, i) => <Star key={i} size={16} className="fill-amber-soft" />)}
            </span>
          </div>
          <p className="mt-2 leading-6 text-muted">{r.comment}</p>
        </div>
      </article>)}
    </Card>
  </div>;
}
