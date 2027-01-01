"use client";

import { feedback } from "@/lib/feedback";
import { useSearchParams } from "next/navigation";
import { Workspace } from "@/components/layout/Workspace";
import { AddToTrip, Favorite } from "@/features/explore/Actions";
import { Card } from "@/components/ui/Card";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Loading, NavLink } from "@/components/layout/Screen";
import { usePlace } from "@/hooks/usePlaces";
import { useTripState } from "@/hooks/useTripState";
import { Gallery } from "@/features/places/Gallery";
import { Information } from "@/features/places/Information";
import { Booking } from "@/features/places/Booking";

export function PlaceSummary({ id }: { id: string }) {
  const params = useSearchParams();
  const tripId = params.get("tripId");
  const detail = <Details id={id}/>;
  return tripId ? <Workspace id={tripId}>{detail}</Workspace> : detail;
}

function Details({ id }: { id: string }) {
  const { data, base } = useTripState();
  const { data: detail, error, refetch } = usePlace(id);
  if (error) return <p role="alert" className="site">{feedback(error).message} <button className="underline" onClick={() => void refetch()}>Thử lại</button></p>;
  if (!detail) return <Loading />;
  const { place, reviews, nearby_places } = detail;
  if (!place) return <div className="space-y-4 p-12 text-center">
    <h1 className="text-2xl font-bold">Không tìm thấy địa điểm</h1><NavLink href={base + "/explore"}>Quay lại Khám phá</NavLink>
  </div>;
  return <div key={id} className="mx-auto max-w-7xl space-y-6 p-6">
    <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2 text-muted">
      <Link href={base + "/explore"} className="hover:text-primary">Khám phá</Link><ChevronRight size={16} />
      {data?.trip.destination ?? place.city}<ChevronRight size={16} /><strong className="text-primary">{place.name}</strong>
    </nav>
    <Gallery place={place} />
    <div className="grid items-start gap-6 lg:grid-cols-[2fr_1fr]">
      <Information place={place} reviews={reviews} />
      {data ? <Booking data={data} place={place} nearby={nearby_places} /> :
        <Card className="sticky top-20 space-y-5 p-5">
          <Favorite id={place.id}/><AddToTrip place={place}/>
          {nearby_places.length > 0 && <h2 className="text-lg font-semibold">Địa điểm lân cận</h2>}
          {nearby_places.map(p => <Link key={p.id} className="block text-primary" href={"/places/" + (p.slug ?? p.id)}>{p.name}</Link>)}
        </Card>}
    </div>
  </div>;
}
