"use client";

import Link from "next/link";
import { ArrowRight, Bookmark, Heart, MapPin } from "lucide-react";
import { SafeImage } from "@/components/ui/SafeImage";
import { localPhoto } from "@/features/places/PlaceImage";
import { useFavorites } from "@/features/places/useFavorites";
import { useSaved } from "@/hooks/useAccount";
import { usePlaces } from "@/hooks/usePlaces";
import type { Place } from "@/types/travel";

function Destination({ place, src }: { place: Place; src: string }) {
  const { favorite, toggle, pending } = useFavorites(place.id);
  return <li className="relative">
    <Link href={"/places/" + encodeURIComponent(place.slug ?? place.id)}
      className="relative block h-44 overflow-hidden rounded-xl sm:h-[clamp(150px,21vh,210px)]">
      <SafeImage src={src} alt="" className="size-full"/>
      <div className="absolute inset-0 flex flex-col justify-end bg-linear-to-t from-midnight/90 via-midnight/15 to-transparent p-3 text-card sm:p-4">
        <h3 className="text-sm leading-tight font-bold sm:text-base">{place.name}</h3>
        <p className="mt-1.5 flex items-center gap-1 text-xs font-medium"><MapPin size={14}/>{place.city}</p>
      </div>
    </Link>
    <button type="button" aria-label={"Lưu " + place.name} aria-pressed={favorite} disabled={pending}
      onClick={() => toggle()} className="absolute top-2.5 right-2.5 grid size-10 place-items-center rounded-full bg-card/95 text-navy hover:text-debt disabled:opacity-70 aria-pressed:text-debt sm:size-9">
      <Heart size={18} fill={favorite ? "currentColor" : "none"}/>
    </button>
  </li>;
}

export function Inspiration() {
  const { data, isPending, error, refetch } = usePlaces();
  const saved = useSaved();
  const cards = data?.flatMap(place => {
    const src = localPhoto(place);
    return src ? [<Destination key={place.id} place={place} src={src}/>] : [];
  }).slice(0, 4);
  return <section aria-labelledby="inspiration" className="space-y-3 pt-1">
    <div className="flex items-center justify-between gap-2">
      <h2 id="inspiration" className="text-base font-bold tracking-tight sm:text-xl">Cảm hứng cho chuyến đi</h2>
      <Link href="/workspace/explore" className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
        Xem tất cả <ArrowRight size={16}/>
      </Link>
    </div>
    {isPending ? <p role="status">Đang tải địa điểm…</p> : error ?
      <p role="alert">Không thể tải địa điểm. <button onClick={() => refetch()} className="text-primary underline">Thử lại</button></p> :
      cards?.length ? <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">{cards}</ul> :
        <p className="text-muted">Chưa có địa điểm nổi bật.</p>}
    {!!saved.data?.length && <Link href="/favorites" className="inline-flex items-center gap-2 py-2 font-semibold text-primary hover:underline">
      <Bookmark size={16}/>Địa điểm bạn đã lưu ({saved.data.length})<ArrowRight size={16}/>
    </Link>}
  </section>;
}
