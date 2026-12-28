"use client";

import { Screen, Loading, NavLink } from "@/components/layout/Screen";
import { usePlace } from "@/hooks/usePlaces";
import { formatCurrency, formatDuration } from "@/lib/format";

export function PlaceSummary({ id }: { id: string }) {
  const { data } = usePlace(id);
  if (!data) return <Loading />;
  const { place, nearby_places } = data;
  if (!place) return <div className="p-10">Không tìm thấy địa điểm. <NavLink href="/explore">Về Khám phá</NavLink></div>;
  return <Screen section={place.city} title={place.name} description={place.short_description} badge={place.category}
    stats={[["Giá vé", place.ticket_price ? formatCurrency(place.ticket_price) : "Miễn phí"],
      ["Thời gian gợi ý", formatDuration(place.suggested_duration_minutes)], ["Lượt đánh giá", place.review_count.toLocaleString("vi-VN")]]}>
    <div className="flex flex-wrap gap-5">Gần đây
      {nearby_places.map(p => <NavLink key={p.id} href={"/places/" + p.id}>{p.name}</NavLink>)}
    </div>
  </Screen>;
}
