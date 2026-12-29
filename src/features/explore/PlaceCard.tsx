import Link from "next/link";
import { Check, Clock, MapPin, Plus, Star, Ticket } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { formatCurrency } from "@/lib/format";
import { useCart } from "./useCart";
import { AddToTrip, Favorite } from "./Actions";
import { useWorkspace } from "@/components/layout/Workspace";
import type { Place, TravelState } from "@/types/travel";
import { PlaceImage } from "../places/PlaceImage";

export function PlaceCard({ place, data }: { place: Place; data?: TravelState }) {
  const { placeUrl, viewer } = useWorkspace();
  const { ids, toggle } = useCart();
  const selected = ids.includes(place.id);
  const days = data?.days.filter(d => data.activities.some(a => a.day_id === d.id && a.place_id === place.id)) ?? [];
  const url = placeUrl(place.slug ?? place.id);
  return <Card className="flex min-w-0 flex-col overflow-hidden">
    <Link href={url} className="relative block">
      <PlaceImage place={place} className="h-48" />
      <div className="absolute inset-x-3 top-3 flex justify-between">
        <Badge className="bg-card text-primary">{place.category}</Badge>
        <Badge className="bg-card text-text"><Star size={16} className="fill-amber-soft text-amber" />
          {place.rating.toLocaleString("vi-VN")} <span className="text-muted">({place.review_count.toLocaleString("vi-VN")})</span>
        </Badge>
      </div>
    </Link>
    <div className="flex flex-1 flex-col gap-2 p-5">
      <div className="flex flex-wrap items-center gap-1 text-xs text-muted">
        <MapPin size={16} />{place.city}
        {days.length > 0 && <span className="ml-auto font-medium text-mint">Đã có trong Ngày {days.map(d => d.day_number).join(", ")}</span>}
      </div>
      <h3 className="text-lg font-bold hover:text-primary"><Link href={url}>{place.name}</Link></h3>
      <p className="mb-2 leading-6 text-muted">{place.short_description}</p>
      <div className="mt-auto flex items-center gap-2 border-t border-border pt-4 pb-2 text-xs text-muted">
        <Clock size={16} />{place.suggested_duration}
        <Ticket className="ml-auto" size={16} /><strong className="text-text">{place.ticket_price ? formatCurrency(place.ticket_price) : "Miễn phí"}</strong>
      </div>
      <Favorite id={place.id}/>
      {!data ? <AddToTrip place={place}/> : !viewer && <Button onClick={() => toggle(place.id)} aria-pressed={selected} className={selected ? "bg-mint-soft! text-mint!" : ""}>
        {selected ? <><Check size={17} />Đã thêm vào giỏ</> : <><Plus size={17} />Thêm vào lịch trình</>}
      </Button>}
    </div>
  </Card>;
}
