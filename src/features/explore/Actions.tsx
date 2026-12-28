"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Heart } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/components/providers/AuthProvider";
import { useTrips } from "@/hooks/useAccount";
import { useWorkspace } from "@/components/layout/Workspace";
import { useFavorites } from "../places/useFavorites";
import { usePlaces } from "@/hooks/usePlaces";
import { useCart } from "./useCart";

function Gate({ close, intent }: { close: () => void; intent: string }) {
  const path = usePathname();
  const params = useSearchParams();
  const next = path + (params.size ? "?" + params : "");
  function remember() {
    // Chỉ giữ thao tác do khách vừa chọn trong tab, không lưu dữ liệu chuyến hay phiên đăng nhập.
    sessionStorage.setItem("travelplan:intent", JSON.stringify({ path, intent }));
  }
  return <Modal open title="Tiếp tục với TravelPlan" onClose={close}>
    <p className="text-muted">Đăng nhập để lưu địa điểm và thêm vào chuyến đi của bạn.</p>
    <div className="mt-6 grid gap-3">
      <Link className="primary-link" onClick={remember} href={"/login?next=" + encodeURIComponent(next)}>Đăng nhập bằng email</Link>
      <Link className="secondary-link" onClick={remember} href={"/register?next=" + encodeURIComponent(next)}>Đăng ký miễn phí</Link>
      <button className="p-2 font-semibold text-muted" onClick={close}>Để sau</button>
    </div>
  </Modal>;
}

function consume(intent: string) {
  const key = "travelplan:intent";
  if (sessionStorage.getItem(key) !== JSON.stringify({ path: location.pathname, intent })) return false;
  sessionStorage.removeItem(key);
  return true;
}

export function Favorite({ id }: { id: string }) {
  const { user } = useAuth();
  const { data, demo } = useWorkspace();
  const { favorite, toggle, ready, pending } = useFavorites(data, id);
  const [gate, show] = useState(false);
  const intent = "save:" + id;
  useEffect(() => {
    if (user && ready && !demo && consume(intent) && !favorite) toggle();
  }, [user, ready, demo, intent, favorite, toggle]);
  return <>
    <button disabled={pending} aria-pressed={favorite} onClick={() => user || demo ? toggle() : show(true)}
      className="flex items-center justify-center gap-2 font-semibold text-primary aria-pressed:text-danger">
      <Heart size={16} fill={favorite ? "currentColor" : "none"}/>{favorite ? "Bỏ lưu" : "Lưu yêu thích"}
    </button>
    {gate && <Gate close={() => show(false)} intent={intent}/>}
  </>;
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
  const { user } = useAuth();
  const [open, show] = useState(false);
  const intent = "add:" + ids.join(",");
  useEffect(() => {
    if (user && consume(intent)) queueMicrotask(() => show(true));
  }, [user, intent]);
  return <>
    <Button disabled={!ids.length} className="w-full" onClick={() => show(true)}>Thêm vào chuyến đi</Button>
    {open && (user ? <Picker ids={ids} close={() => show(false)}/> : <Gate intent={intent} close={() => show(false)}/>)}
  </>;
}

export function PublicCart() {
  const { ids, toggle, clear, replace } = useCart();
  const { user } = useAuth();
  const params = useSearchParams();
  const { data } = usePlaces();
  useEffect(() => {
    if (!user || !data) return;
    const raw = sessionStorage.getItem("travelplan:intent");
    if (!raw) return;
    try {
      const saved = JSON.parse(raw);
      if (saved.path !== "/explore" || !saved.intent.startsWith("add:")) return;
      const keys: string[] = saved.intent.slice(4).split(",");
      if (keys.every(k => data.some(p => p.id === k)) && keys.join() !== ids.join()) replace(keys);
    } catch { sessionStorage.removeItem("travelplan:intent"); }
  }, [user, data, ids, replace]);
  const search = new URLSearchParams({ destination: params.get("q") || params.get("city") || "",
    start: params.get("start") ?? "", end: params.get("end") ?? "" });
  return <aside className="sticky top-20 space-y-4 rounded-xl border border-border bg-card p-5">
    <h2 className="text-lg font-semibold">Giỏ địa điểm đã chọn ({ids.length})</h2>
    {ids.map(id => <div key={id} className="flex justify-between gap-3">{data?.find(p => p.id === id)?.name}
      <button className="text-danger" onClick={() => toggle(id)}>Bỏ</button></div>)}
    {ids.length ? <button className="text-muted" onClick={clear}>Xóa tất cả</button> : <p className="text-muted">Chọn địa điểm để lên lịch.</p>}
    <AddToTrip ids={ids}/>
    <Link className="secondary-link w-full" href={"/trips/new?" + search}>Lên kế hoạch miễn phí</Link>
  </aside>;
}
