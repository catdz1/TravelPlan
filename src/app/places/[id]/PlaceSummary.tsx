"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Loading, NavLink } from "@/components/layout/Screen";
import { usePlace } from "@/hooks/usePlaces";
import { useTripState } from "@/hooks/useTripState";
import { Gallery } from "@/features/places/Gallery";
import { Information } from "@/features/places/Information";
import { Booking } from "@/features/places/Booking";

export function PlaceSummary({ id }: { id: string }) {
  const { data } = useTripState();
  const { data: detail } = usePlace(id);
  if (!data || !detail) return <Loading />;
  const { place, reviews, nearby_places } = detail;
  if (!place) return <div className="space-y-4 p-12 text-center">
    <h1 className="text-2xl font-bold">Không tìm thấy địa điểm</h1><NavLink href="/explore">Quay lại Khám phá</NavLink>
  </div>;
  return <div key={id} className="mx-auto max-w-7xl space-y-6 p-6">
    <nav aria-label="Đường dẫn" className="flex items-center gap-2 text-muted">
      <Link href="/explore" className="hover:text-primary">Khám phá</Link><ChevronRight size={16} />
      {data.trip.destination}<ChevronRight size={16} /><strong className="text-primary">{place.name}</strong>
    </nav>
    <Gallery place={place} />
    <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
      <Information place={place} reviews={reviews} />
      <Booking data={data} place={place} nearby={nearby_places} />
    </div>
  </div>;
}
