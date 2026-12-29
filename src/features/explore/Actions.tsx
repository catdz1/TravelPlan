"use client";

import { useState } from "react";
import Link from "next/link";
import { Heart } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useTrips } from "@/hooks/useAccount";
import { useFavorites } from "../places/useFavorites";
import type { Place } from "@/types/travel";

export function Favorite({ id }: { id: string }) {
  const { favorite, toggle, pending } = useFavorites(id);
  return <button disabled={pending} aria-pressed={favorite} onClick={() => toggle()}
    className="flex items-center justify-center gap-2 font-semibold text-primary aria-pressed:text-danger">
    <Heart size={16} fill={favorite ? "currentColor" : "none"}/>{favorite ? "Bỏ lưu" : "Lưu yêu thích"}
  </button>;
}

export function AddToTrip({ place }: { place: Place }) {
  const { data, isPending } = useTrips();
  const [open, show] = useState(false);
  const create = "/trips/new?place=" + encodeURIComponent(place.slug ?? place.id);
  if (!isPending && !data?.trips.length) return <Link href={create} className="primary-link">Thêm vào chuyến đi</Link>;
  return <>
    <Button disabled={isPending} className="w-full" onClick={() => show(true)}>Thêm vào chuyến đi</Button>
    {open && <Modal open title="Chọn chuyến đi" onClose={() => show(false)}>
      <div className="grid gap-3">
        {data?.trips.filter(t => t.role !== "VIEWER").map(t => <Link key={t.id} className="secondary-link"
          href={"/trips/" + t.id + "/explore?cart=" + encodeURIComponent(place.id)}>{t.title}</Link>)}
        <Link className="primary-link" href={create}>Tạo chuyến đi mới</Link>
      </div>
    </Modal>}
  </>;
}
