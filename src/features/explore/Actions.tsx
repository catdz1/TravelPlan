"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Heart } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useTrips } from "@/hooks/useAccount";
import { useFavorites } from "../places/useFavorites";
import { usePlaces } from "@/hooks/usePlaces";
import { useCart } from "./useCart";

export function Favorite({ id }: { id: string }) {
  const { favorite, toggle, pending } = useFavorites(id);
  return <button disabled={pending} aria-pressed={favorite} onClick={() => toggle()}
      className="flex items-center justify-center gap-2 font-semibold text-primary aria-pressed:text-danger">
      <Heart size={16} fill={favorite ? "currentColor" : "none"}/>{favorite ? "Bỏ lưu" : "Lưu yêu thích"}
    </button>;
}

function Picker({ ids, close }: { ids: string[]; close: () => void }) {
  const { data, error } = useTrips();
  const params = useSearchParams();
  const cart = encodeURIComponent(ids.join(","));
  const query = new URLSearchParams({ destination: params.get("q") || params.get("city") || "",
    start: params.get("start") ?? "", end: params.get("end") ?? "", cart: ids.join(",") });
  return <Modal open title="Chọn chuyến đi" onClose={close}>
    <div className="grid gap-3">
      {error && <p role="alert">{error.message}</p>}
      {data?.trips.filter(t => t.role !== "VIEWER").map(t => <Link key={t.id} className="secondary-link"
        href={"/trips/" + t.id + "/explore?cart=" + cart}>{t.title}</Link>)}
      <Link className="primary-link" href={"/trips/new?" + query}>Tạo chuyến đi mới</Link>
    </div>
  </Modal>;
}

export function AddToTrip({ ids }: { ids: string[] }) {
  const [open, show] = useState(false);
  return <>
    <Button disabled={!ids.length} className="w-full" onClick={() => show(true)}>Thêm vào chuyến đi</Button>
    {open && <Picker ids={ids} close={() => show(false)}/>}
  </>;
}

export function AccountCart() {
  const { ids, toggle, clear } = useCart();
  const params = useSearchParams();
  const { data } = usePlaces();
  const search = new URLSearchParams({ destination: params.get("q") || params.get("city") || "",
    start: params.get("start") ?? "", end: params.get("end") ?? "" });
  return <aside className="sticky top-20 space-y-4 rounded-xl border border-border bg-card p-5">
    <h2 className="text-lg font-semibold">Giỏ địa điểm đã chọn ({ids.length})</h2>
    {ids.map(id => <div key={id} className="flex justify-between gap-3">{data?.find(p => p.id === id)?.name}
      <button className="text-danger" onClick={() => toggle(id)}>Bỏ</button></div>)}
    {ids.length ? <button className="text-muted" onClick={clear}>Xóa tất cả</button> : <p className="text-muted">Chọn địa điểm để lên lịch.</p>}
    <AddToTrip ids={ids}/>
    <Link className="secondary-link w-full" href={"/trips/new?" + search}>Tạo chuyến đi</Link>
  </aside>;
}
