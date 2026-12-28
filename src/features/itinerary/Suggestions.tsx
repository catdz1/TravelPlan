import { useWorkspace } from "@/components/layout/Workspace";
import Link from "next/link";
import { useState } from "react";
import { useDraggable } from "@dnd-kit/core";
import { GripVertical, Plus, Search, X } from "lucide-react";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { PlaceImage } from "@/features/places/PlaceImage";
import { categoryTheme, toActivityCategory } from "@/lib/category-theme";
import { formatCurrency, formatDuration } from "@/lib/format";
import type { ExpenseCategory, Place } from "@/types/travel";

const categories: ExpenseCategory[] = ["Tham quan", "Ăn uống", "Di chuyển", "Lưu trú", "Mua sắm"];

function Suggestion({ place, add }: { place: Place; add: (place: Place) => void }) {
  const { placeUrl } = useWorkspace();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: place.id, data: { place, label: place.name },
  });
  const theme = categoryTheme[toActivityCategory(place.expense_category)];
  return <div ref={setNodeRef} className={`flex items-center gap-2 rounded-xl border border-border p-2 hover:border-primary ${isDragging ? "opacity-40" : ""}`}>
    <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={"Kéo " + place.name}
      className="touch-none cursor-grab! text-muted hover:text-primary active:cursor-grabbing!"><GripVertical size={17} /></button>
    <PlaceImage place={place} className="size-12 shrink-0 rounded-lg" />
    <div className="min-w-0 flex-1 space-y-1">
      <Link href={placeUrl(place.id)} title={place.name} className="block truncate font-semibold hover:text-primary">{place.name}</Link>
      <Badge className={theme.badge}>{theme.label}</Badge>
      <p className="text-xs text-muted">{formatDuration(place.suggested_duration_minutes)} · {place.ticket_price ? formatCurrency(place.ticket_price) : "Miễn phí"}</p>
    </div>
    <button aria-label={"Thêm " + place.name} title="Thêm vào cuối ngày" onClick={() => add(place)}
      className="rounded-full border border-primary p-0.5 text-primary hover:bg-primary-soft"><Plus size={16} /></button>
  </div>;
}

export function Suggestions({ places, add, create }: {
  places: Place[]; add: (place: Place) => void; create: () => void;
}) {
  const [city, setCity] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<ExpenseCategory>();
  const results = places.filter(p => (!city || city === p.city) && (!category || category === p.expense_category)
    && [p.name, p.full_address].some(s => s.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi"))));

  return <Card className="flex min-h-0 min-w-0 flex-col overflow-hidden">
    <div className="space-y-3 border-b border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="text-base font-semibold">Địa điểm gợi ý</h2>
        <Select aria-label="Khu vực" value={city} onChange={e => setCity(e.target.value)} className="py-1! text-xs">
          <option value="">Tất cả</option>
          {[...new Set(places.map(p => p.city))].map(c => <option key={c}>{c}</option>)}
        </Select>
      </div>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-canvas px-3 py-2 text-muted focus-within:border-primary">
        <Search size={16} />
        <input aria-label="Tìm địa điểm gợi ý" placeholder="Tìm địa điểm, quán ăn..." className="min-w-0 flex-1 text-text outline-none!"
          value={query} onChange={e => setQuery(e.target.value)} />
        {query && <button aria-label="Xóa tìm kiếm" onClick={() => setQuery("")}><X size={16} /></button>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[undefined, ...categories].map(c => <button key={c ?? "all"} aria-pressed={category === c} onClick={() => setCategory(c)}
          className="rounded-full bg-surface-low px-2.5 py-1.5 text-xs font-medium hover:bg-blue-soft aria-pressed:bg-primary aria-pressed:text-card">
          {c ?? "Tất cả"}
        </button>)}
      </div>
    </div>
    <div className="max-h-96 flex-1 space-y-2 overflow-y-auto p-3 lg:max-h-none">
      {results.map(place => <Suggestion key={place.id} place={place} add={add} />)}
      {!results.length && <p className="p-4 text-center text-sm leading-6 text-muted">
        Không tìm thấy địa điểm. Chọn “Hoạt động tự tạo” để thêm hoạt động của riêng bạn.
      </p>}
    </div>
    <div className="border-t border-border p-3">
      <button onClick={create} className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary-soft py-2 font-semibold text-primary hover:bg-blue-soft">
        <Plus size={17} />Hoạt động tự tạo
      </button>
    </div>
  </Card>;
}
