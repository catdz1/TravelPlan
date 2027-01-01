import { feedback } from "@/lib/feedback";
import { ticketLabel } from "@/lib/place-info";
import { MAX_ACTIVITIES_PER_DAY, activityLimitMessage } from "@/lib/validation/limits";
import { useCreateRetry } from "@/hooks/useCreateRetry";
import { useEffect, useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useCartPlaces } from "@/hooks/usePlaces";
import { useCart } from "./useCart";
import { ShoppingBasket, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { useUiStore } from "@/store/useUiStore";
import { useTripMutations } from "@/hooks/useTripMutations";
import { formatCurrency, formatDuration } from "@/lib/format";
import { daySummary } from "@/lib/selectors";
import type { Place, TravelState } from "@/types/travel";
import { DaySelect, useDay } from "../places/DaySelect";
import { PlaceImage } from "../places/PlaceImage";

export function Cart({ data, catalog }: { data: TravelState; catalog?: Place[] }) {
  const { ids, clear, toggle, replace } = useCart();
  const cart = useSearchParams().get("cart");
  const path = usePathname();
  const router = useRouter();
  const incoming = path.startsWith("/trips/") && cart;
  const selected = incoming ? [...new Set(incoming.split(",").filter(Boolean))] : ids;
  const lookup = useCartPlaces(selected.filter(id => !catalog?.some(p => p.id === id)));
  const items = [...(catalog ?? []), ...lookup.data];
  const places = selected.map(id => items.find(p => p.id === id)).filter(p => p !== undefined);
  const resolved = places.map(p => p.id).join(",");
  useEffect(() => {
    if (!incoming || lookup.loading || lookup.error) return;
    if (resolved !== ids.join(",")) replace(resolved ? resolved.split(",") : []);
    router.replace(path);
  }, [incoming, lookup.loading, lookup.error, resolved, ids, path, replace, router]);
  const toast = useUiStore(s => s.toast);
  const day = useDay(data.days);
  const { addPlacesBatchToDay } = useTripMutations();
  const [startTime, setTime] = useState("");
  const duration = places.reduce((sum,p) => sum + p.suggested_duration_minutes, 0);
  const cost = places.some(p => p.ticket_price == null) ? null : places.reduce((sum,p) => sum + (p.ticket_price ?? 0), 0);
  const activities = day ? daySummary(day.id, data.activities).items : [];
  const last = activities.at(-1);
  const [h, m] = (last?.start_time ?? "08:00").split(":").map(Number);
  const next = h * 60 + m + (last?.duration_minutes ?? 0);
  const suggested = next + duration > 1440 ? "08:00" :
    [Math.floor(next / 60), next % 60].map(n => String(n).padStart(2, "0")).join(":");
  const body = { dayId: day?.id, placeIds: places.map(p => p.id), startTime: startTime || suggested };
  const retry = useCreateRetry<typeof body, unknown>(addPlacesBatchToDay.mutateAsync, () => body, (_, sent, unchanged) => {
    if (unchanged) { clear(); setTime(""); }
    const number = data.days.find(d => d.id === sent.dayId)?.day_number;
    toast("Đã thêm " + sent.placeIds.length + " địa điểm" + (number ? " vào Ngày " + number : "") + ".", "itinerary");
  });
  return <aside className="sticky top-32">
    <Card className="space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <ShoppingBasket className="text-primary" size={20} />
        <h2 className="mr-auto text-base font-semibold">Giỏ địa điểm đã chọn ({places.length})</h2>
        <button onClick={clear} disabled={!places.length} className="text-xs text-danger disabled:text-muted">Xóa tất cả</button>
      </div>
      <ul className="max-h-[min(36vh,360px)] divide-y divide-border overflow-auto">
        {places.map(p => <li key={p.id} className="flex items-center gap-3 py-3">
          <PlaceImage place={p} className="size-14 shrink-0 rounded-xl" />
          <div className="mr-auto">
            <strong>{p.name}</strong>
            <p className="mt-1 text-xs text-muted">{formatDuration(p.suggested_duration_minutes)} · {ticketLabel(p.ticket_price)}{p.ticket_price != null && "/người"}</p>
          </div>
          <button className="text-muted hover:text-danger" aria-label={"Bỏ " + p.name} onClick={() => toggle(p.id)}><X size={17} /></button>
        </li>)}
        {lookup.error ? <li role="alert">{feedback(lookup.error).message} <button className="underline" onClick={lookup.retry}>Thử lại</button></li> : lookup.loading ? <li role="status">Đang tải giỏ…</li> : !places.length && <li className="grid justify-items-center gap-3 py-8 text-center text-muted">
          <span className="rounded-full bg-primary-soft p-4 text-primary"><ShoppingBasket size={20} /></span>
          <strong>Chưa có địa điểm nào</strong>
          <p className="text-xs">Chọn địa điểm từ danh sách để lên lịch.</p>
        </li>}
      </ul>
      <div className="space-y-3 rounded-xl bg-canvas p-4 text-sm">
        <div className="flex justify-between">Thời gian gợi ý<strong>{formatDuration(duration)}</strong></div>
        <div className="flex justify-between">Chi phí vé cho 1 người<strong className="text-primary">{cost == null ? "Chưa đủ dữ liệu" : formatCurrency(cost)}</strong></div>
      </div>
      <form className="space-y-4" onSubmit={e => {
        e.preventDefault();
        if (!retry.pending && activities.length + places.length > MAX_ACTIVITIES_PER_DAY) return toast(activityLimitMessage, "error");
        void retry.run(body);
      }}>
        <DaySelect days={data.days} />
        {places.length > 0 && <label className="flex items-center justify-between gap-2 text-xs">Giờ bắt đầu
          <Input className="w-24" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Nhập giờ theo định dạng HH:mm" placeholder={suggested} value={startTime} onChange={e => setTime(e.target.value)} />
        </label>}
        {places.length > 0 && !startTime && next + duration > 1440 &&
          <p className="text-xs text-amber">Không đủ giờ để nối tiếp lịch. Giờ gợi ý có thể trùng hoạt động khác.</p>}
        {!retry.pending && activities.length + places.length > MAX_ACTIVITIES_PER_DAY &&
          <p role="alert" className="text-danger">{activityLimitMessage}</p>}
        {retry.feedback}
        <Button className="w-full py-3!" type="submit" disabled={lookup.loading || !!lookup.error || !day || !places.length || retry.busy}>
          <Plus size={17} />Thêm vào lịch trình ngày
        </Button>
      </form>
    </Card>
  </aside>;
}
