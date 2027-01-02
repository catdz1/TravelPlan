import { haversineKm, validPoint } from "@/lib/geo";
import { formatDistance } from "@/lib/format";
import Link from "next/link";
import { ArrowUpRight, Check, Clock, MapPin, Plus, Star, Ticket } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ticketLabel, statusLabel } from "@/lib/place-info";
import { Provenance } from "../places/Provenance";
import { useCart } from "./useCart";
import { AddToTrip, Favorite } from "./Actions";
import { useWorkspace } from "@/components/layout/Workspace";
import type { Place, TravelState } from "@/types/travel";
import { photos, PlaceImage } from "../places/PlaceImage";

function Rating({ place }: { place: Place }) {
  if (!place.rating || !place.review_count || (place.dataStatus !== "VERIFIED" && place.dataStatus !== "REFERENCE")) return <span className="text-xs text-muted">Chưa có đánh giá</span>;
  return <span className="inline-flex items-center gap-1 font-bold">
    <Star size={15} className="fill-apricot text-apricot"/>
    {place.rating.toLocaleString("vi-VN")}
  </span>;
}

export function FeaturedPlaces({ places }: { places: Place[] }) {
  const { placeUrl } = useWorkspace();
  // Dùng góc chụp khác với ảnh bìa trong danh sách bên dưới.
  const featured = places.filter(place => photos(place).length > 1)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.review_count ?? 0) - (a.review_count ?? 0)).slice(0, 3);
  if (!featured.length) return null;
  return <section aria-labelledby="featured" className="space-y-3">
    <h2 id="featured" className="text-lg font-bold tracking-tight">Điểm đến nổi bật</h2>
    <ul className="flex snap-x gap-4 overflow-x-auto pb-1 md:grid md:grid-cols-3 md:overflow-visible md:pb-0">
      {featured.map((place, index) => <li key={place.id} className="w-[85%] shrink-0 snap-start md:w-auto">
        <Link href={placeUrl(place.slug ?? place.id)} aria-label={"Khám phá " + place.name}
          className="group relative block h-40 overflow-hidden rounded-2xl text-card outline-offset-[-3px] lg:h-[clamp(160px,22vh,210px)]">
          <PlaceImage place={place} index={Math.floor(photos(place).length / 2)} load={index === 0 ? "primary" : undefined} className="size-full"/>
          <div className="absolute inset-0 flex items-end justify-between gap-3 bg-linear-to-t from-midnight/90 via-midnight/20 to-transparent p-4 xl:p-5">
            <div>
              <p className="line-clamp-2 text-lg leading-tight font-bold tracking-tight xl:text-xl">{place.name}</p>
              <div className="mt-2 flex items-center gap-3 text-[13px] font-medium">
                <span className="flex items-center gap-1"><MapPin size={15}/>{place.city}</span>
                <span>{statusLabel(place.dataStatus)}</span>
              </div>
            </div>
            <span className="grid size-9 shrink-0 place-items-center rounded-full border border-card/60 bg-card/15 transition-colors group-hover:bg-card group-hover:text-primary">
              <ArrowUpRight size={18}/>
            </span>
          </div>
        </Link>
      </li>)}
    </ul>
  </section>;
}

export function PlaceCard({ place, data, anchor, onAnchor }: {
  place: Place; data?: TravelState; anchor?: Pick<Place, "lat" | "lng">; onAnchor?: () => void;
}) {
  const { placeUrl, viewer } = useWorkspace();
  const { ids, toggle } = useCart();
  const selected = ids.includes(place.id);
  const days = data?.days.filter(d => data.activities.some(a => a.day_id === d.id && a.place_id === place.id)) ?? [];
  const url = placeUrl(place.slug ?? place.id);
  return <Card className="flex h-full min-w-0 flex-col overflow-hidden transition-shadow hover:shadow-md">
    <div className="relative">
      <Link href={url} className="block focus-visible:-outline-offset-4">
        <PlaceImage place={place} load="near" className={`aspect-[16/10] w-full ${photos(place).length ? "" : "lg:aspect-video"}`}/>
        <Badge className="absolute top-3 left-3 bg-card/95 text-primary">{place.category}</Badge>
      </Link>
      <Favorite id={place.id} placeName={place.name}/>
    </div>
    <div className="flex flex-1 flex-col gap-2 p-4">
      <Provenance place={place} />
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <span className="flex items-center gap-1 text-ink"><MapPin size={15}/>{place.city}</span>
        <Rating place={place}/>
      </div>
      <h3 className="text-base leading-snug font-bold hover:text-primary">
        <Link href={url} className="line-clamp-2 wrap-anywhere" title={place.name}>{place.name}</Link>
      </h3>
      {onAnchor && validPoint(place) && <button className="self-start py-1 text-left text-xs font-semibold text-primary hover:underline"
        onClick={onAnchor} aria-label={"Chọn " + place.name + " làm mốc"}>
        {anchor && (anchor.lat !== place.lat || anchor.lng !== place.lng)
          ? formatDistance(haversineKm(anchor, place)) + " · Đổi mốc" : anchor ? "Mốc hiện tại" : "Chọn làm mốc khoảng cách"}
      </button>}
      {days.length > 0 && <p className="text-xs font-semibold text-mint">Đã có trong Ngày {days.map(d => d.day_number).join(", ")}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2 pb-1 text-[13px] text-ink">
        {place.suggested_duration && <span className="flex items-center gap-1.5"><Clock size={15}/>{place.suggested_duration}</span>}
        <strong className={place.ticket_price == null ? "flex items-center gap-1.5 font-medium text-muted" : "flex items-center gap-1.5 text-primary"}>
          <Ticket size={16}/>{ticketLabel(place.ticket_price)}
        </strong>
      </div>
      {!data ? <AddToTrip place={place}/> : !viewer && <Button onClick={() => toggle(place.id)} aria-pressed={selected} className={selected ? "bg-mint-soft! text-mint!" : ""}>
        {selected ? <><Check size={17}/>Đã thêm vào giỏ</> : <><Plus size={17}/>Thêm vào lịch trình</>}
      </Button>}
    </div>
  </Card>;
}
