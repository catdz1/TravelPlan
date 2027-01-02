import { useState } from "react";
import { ChevronLeft, ChevronRight, Images } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { PlaceImage, photos } from "./PlaceImage";
import type { Place } from "@/types/travel";

export function Gallery({ place }: { place: Place }) {
  const [current, setCurrent] = useState<number | null>(null);
  const count = photos(place).length;
  return <section className={`relative grid gap-3 overflow-hidden rounded-2xl ${count > 1 ? "h-[420px] grid-cols-[7fr_5fr] lg:h-[clamp(18rem,42dvh,26.25rem)]" : "h-72"}`}>
    <PlaceImage place={place} load="primary" className="size-full" />
    {count > 1 && <div className={`grid gap-3 ${count > 2 ? "grid-rows-2" : ""}`}>
      <PlaceImage place={place} index={1} className="size-full" />
      {count > 2 && <div className={`grid gap-3 ${count > 3 ? "grid-cols-2" : ""}`}>
        <PlaceImage place={place} index={2} className="size-full" />
        {count > 3 && <PlaceImage place={place} index={3} className="size-full" />}
      </div>}
    </div>}
    {count > 0 ? <button className="absolute right-4 bottom-4 flex items-center gap-2 rounded-lg border border-border bg-card/95 px-4 py-2 font-semibold hover:bg-card"
      onClick={() => setCurrent(0)}><Images size={17} />Xem tất cả ảnh</button> :
      <p className="absolute inset-x-0 bottom-16 text-center text-muted">Chưa có ảnh địa điểm</p>}
    {current !== null && <Modal open title={place.name} onClose={() => setCurrent(null)}>
      <PlaceImage place={place} index={current} className="aspect-video rounded-xl [&_img]:object-contain!" />
      <div className="mt-4 flex items-center justify-between">
        <button disabled={count < 2} aria-label="Ảnh trước" onClick={() => setCurrent((current + count - 1) % count)}><ChevronLeft size={20} /></button>
        {current + 1} / {count}
        <button disabled={count < 2} aria-label="Ảnh tiếp theo" onClick={() => setCurrent((current + 1) % count)}><ChevronRight size={20} /></button>
      </div>
    </Modal>}
  </section>;
}
