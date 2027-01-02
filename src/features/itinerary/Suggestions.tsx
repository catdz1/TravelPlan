import { usePlaces } from "@/hooks/usePlaces";
import { useWorkspace } from "@/components/layout/Workspace";
import Link from "next/link";
import { useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import { Clock, GripVertical, Plus, Search, Ticket, X } from "lucide-react";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { PlaceImage } from "@/features/places/PlaceImage";
import { categoryTheme, toActivityCategory } from "@/lib/category-theme";
import { regions, ticketLabel } from "@/lib/place-info";
import { formatDuration } from "@/lib/format";
import type { ExpenseCategory, Place } from "@/types/travel";

const categories: ExpenseCategory[] = ["Tham quan", "Ăn uống", "Di chuyển", "Lưu trú", "Mua sắm"];

function Suggestion({ place, add }: { place: Place; add: (place: Place) => void }) {
  const { placeUrl } = useWorkspace();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: place.id, data: { place, label: place.name },
  });
  const theme = categoryTheme[toActivityCategory(place.expense_category)];
  return <div ref={setNodeRef} className={`flex items-center gap-1.5 rounded-xl border border-border py-2 pr-2 pl-1.5 hover:border-primary ${isDragging ? "opacity-40" : ""}`}>
    <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={"Kéo " + place.name}
      className="touch-none cursor-grab! text-ink hover:text-primary active:cursor-grabbing!"><GripVertical size={17} /></button>
    <PlaceImage place={place} load="near" className="size-14 shrink-0 rounded-lg" />
    <div className="min-w-0 flex-1 space-y-1">
      <Link href={placeUrl(place.id)} title={place.name} className="line-clamp-2 leading-[1.3] font-bold wrap-anywhere hover:text-primary">{place.name}</Link>
      <Badge className={theme.badge + " px-2! py-0.5!"}>{theme.label}</Badge>
      <p className="flex flex-wrap gap-x-2 gap-y-1 text-[13px] font-medium text-ink">
        <span className="flex items-center gap-1"><Clock size={15}/>{formatDuration(place.suggested_duration_minutes)}</span>
        <span className="flex items-center gap-1"><Ticket size={15}/>{ticketLabel(place.ticket_price)}</span>
      </p>
    </div>
    <button aria-label={"Thêm " + place.name} title="Thêm vào cuối ngày" onClick={() => add(place)}
      className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-primary hover:bg-primary hover:text-card"><Plus size={18} /></button>
  </div>;
}

export function Suggestions({ disabled, add, create }: {
  disabled: boolean; add: (place: Place) => void; create: () => void;
}) {
  const { id } = useWorkspace();
  const [city, setCity] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>();
  const { data: results = [], cities, isPending, refetch, error, hasNextPage, fetchNextPage, isFetchingNextPage } = usePlaces({
    city, keyword: query, expenseCategory: category && toActivityCategory(category).toUpperCase(),
  }, !!id, id);

  return <Card inert={disabled} className="flex min-h-0 min-w-0 flex-col overflow-hidden">
    <div className="space-y-2.5 border-b border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="text-base font-bold">Địa điểm gợi ý</h2>
        <Select aria-label="Khu vực" value={city} onChange={e => setCity(e.target.value)} className="py-1! text-[13px]">
          <option value="">Tất cả</option>
          {regions(cities).map(c => <option key={c}>{c}</option>)}
        </Select>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-canvas px-3 py-1.5 text-muted focus-within:border-primary">
        <Search size={16} />
        <input maxLength={150} aria-label="Tìm địa điểm gợi ý" placeholder="Tìm địa điểm, quán ăn..." className="min-w-0 flex-1 text-text"
          value={query} onChange={e => setQuery(e.target.value)} />
        {query && <button aria-label="Xóa tìm kiếm" onClick={() => setQuery("")}><X size={16} /></button>}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[undefined, ...categories].map(c => <button key={c ?? "all"} aria-pressed={category === c} onClick={() => setCategory(c)}
          className="rounded-full bg-surface-low px-1.5 py-1 text-xs font-medium hover:bg-blue-soft aria-pressed:bg-primary aria-pressed:text-card">
          {c ?? "Tất cả"}
        </button>)}
      </div>
    </div>
    <div className="max-h-96 min-h-0 space-y-2 overflow-y-auto p-2.5 lg:max-h-none lg:flex-1">
      {results.map(place => <Suggestion key={place.id} place={place} add={add} />)}
      {hasNextPage && <button className="w-full py-2 font-semibold text-primary" disabled={isFetchingNextPage}
        onClick={() => void fetchNextPage()}>{isFetchingNextPage ? "Đang tải…" : "Xem thêm"}</button>}
      {isPending ? <p role="status">Đang tải địa điểm…</p> : error ? <p role="alert">{error.message} <button className="underline" onClick={() => void refetch()}>Thử lại</button></p> : !results.length && <p className="p-4 text-center text-sm leading-6 text-muted">
        {(category || city || query) && <button className="block text-primary underline" onClick={() => { setCity(""); setQuery(""); setCategory(undefined); }}>Xóa bộ lọc</button>}
        Không tìm thấy địa điểm. Chọn “Hoạt động tự tạo” để thêm hoạt động của riêng bạn.
      </p>}
    </div>
    <div className="border-t border-border p-2.5">
      <button onClick={create} className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary-soft py-2 font-semibold text-primary hover:bg-blue-soft">
        <Plus size={17} />Hoạt động tự tạo
      </button>
    </div>
  </Card>;
}
