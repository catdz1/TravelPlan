import { MAX_NOTE_LENGTH, MAX_VND } from "@/lib/validation/limits";
import { useWorkspace } from "@/components/layout/Workspace";
import Link from "next/link";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { PlaceImage } from "@/features/places/PlaceImage";
import { ChevronUp, ChevronDown, Clock, GripVertical, Pencil, MapPinOff, Timer, Trash2, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { categoryTheme } from "@/lib/category-theme";
import { useState } from "react";
import type { Activity, Place } from "@/types/travel";

type Fields = Pick<Activity, "duration_minutes" | "cost" | "note" | "start_time">;
interface Props {
  item: Activity;
  place?: Place;
  duplicate: boolean;
  warnings: string[];
  selected: boolean;
  focus: () => void;
  up?: () => void;
  down?: () => void;
  edit: () => void;
  remove: () => void;
  save: (patch: Partial<Fields>) => void;
}

export function ActivityCard({ item, place, duplicate, warnings, selected, focus, up, down, edit, remove, save }: Props) {
  const { viewer, placeUrl } = useWorkspace();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ disabled: viewer, id: item.id, data: { label: item.title } });
  const [invalid, setInvalid] = useState<{ field: keyof Fields; message: string }>();
  const theme = categoryTheme[item.category];
  function commit(field: keyof Fields, input: HTMLInputElement) {
    setInvalid(undefined);
    let raw = input.value.trim();
    if (field === "cost" && /^\d{1,3}(\.\d{3})+$/.test(raw)) raw = raw.replaceAll(".", "");
    input.value = raw;
    if (raw === String(item[field])) return;
    if (field === "note") return save({ note: raw });
    if (field === "start_time") {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) return save({ start_time: raw });
      setInvalid({ field, message: "Nhập giờ từ 00:00 đến 23:59." });
    } else {
      const number = Number(raw);
      if (raw && Number.isSafeInteger(number) && number >= (field === "cost" ? 0 : 1) && number <= (field === "cost" ? MAX_VND : 1440)) return save({ [field]: number });
      setInvalid({ field, message: field === "cost" ? "Chi phí phải là số nguyên từ 0 đến 2.147.483.647 đ." : "Thời lượng phải từ 1 đến 1440 phút." });
    }
    input.value = String(item[field]);
  }
  function editor(field: keyof Fields, label: string) {
    return {
      readOnly: viewer,
      "aria-invalid": invalid?.field === field,
      "aria-describedby": invalid?.field === field ? "invalid-" + item.id : undefined,
      "aria-label": label + " · " + item.title,
      defaultValue: field === "cost" ? item.cost.toLocaleString("vi-VN") : item[field],
      onFocus: (e: React.FocusEvent<HTMLInputElement>) => {
        if (field === "cost") {
          e.currentTarget.value = String(item.cost);
          e.currentTarget.select();
        }
      },
      onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
        commit(field, e.currentTarget);
        if (field === "cost") e.currentTarget.value = Number(e.currentTarget.value).toLocaleString("vi-VN");
      },
      onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Escape") e.currentTarget.value = String(item[field]);
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      },
    };
  }

  return <article ref={setNodeRef} id={"activity-" + item.id} data-selected={selected}
    style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }}
    onClick={e => { if (!(e.target as HTMLElement).closest("input,button,a,label")) focus(); }}
    className={`space-y-1.5 rounded-xl border border-border bg-card px-2.5 py-2 data-[selected=true]:border-primary data-[selected=true]:bg-primary-soft ${place ? "cursor-pointer hover:border-primary" : ""}`}>
    <div className="flex items-center gap-2">
      {!viewer && <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={"Sắp xếp " + item.title}
        className="touch-none cursor-grab! text-ink hover:text-primary active:cursor-grabbing!"><GripVertical size={18}/></button>}
      <button aria-label={place ? "Xem trên bản đồ " + item.title : "Không có tọa độ"} disabled={!place} onClick={focus}
        className="relative grid size-12 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary">
        {place ? <PlaceImage place={place} className="size-full rounded-lg"/> : <MapPinOff size={19}/>}
        <span style={{ backgroundColor: theme.color }}
          className="absolute -top-1 -left-1 grid size-5 place-items-center rounded-full text-xs font-bold text-card ring-2 ring-card">
          {item.order_index}
        </span>
      </button>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="leading-snug font-bold wrap-anywhere">
          {item.place_id ? <Link className="hover:text-primary hover:underline" href={placeUrl(item.place_id)}>{item.title}</Link> : item.title}
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge className={theme.badge + " px-2! py-0.5!"}>{theme.label}</Badge>
          {warnings.map(label => <Badge key={label} tone="warning">{label}</Badge>)}
          {duplicate && <Badge tone="warning">Trùng trong ngày</Badge>}
        </div>
      </div>
      {!viewer && <div className="grid shrink-0 grid-cols-2 gap-1">
        <button aria-label={"Đưa lên " + item.title} disabled={!up} onClick={up} className="grid h-5 place-items-center rounded text-primary disabled:text-border"><ChevronUp size={17}/></button>
        <button aria-label={"Đưa xuống " + item.title} disabled={!down} onClick={down} className="grid h-5 place-items-center rounded text-primary disabled:text-border"><ChevronDown size={17}/></button>
        <button aria-label={"Sửa " + item.title} title="Sửa hoạt động" onClick={edit}
          className="grid size-8 place-items-center rounded-lg bg-primary-soft text-primary hover:bg-primary hover:text-card">
          <Pencil size={17}/>
        </button>
        <button aria-label={"Xóa " + item.title} title="Xóa hoạt động" onClick={remove}
          className="grid size-8 place-items-center rounded-lg bg-danger-soft/50 text-danger hover:bg-danger hover:text-card">
          <Trash2 size={17}/>
        </button>
      </div>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[13px] font-medium leading-4 text-ink tabular-nums">
      <label className="flex items-center gap-1"><Clock size={16}/>
        <input key={item.start_time} className="w-14 rounded-md border border-border bg-canvas py-1 text-center font-semibold"
          maxLength={5} {...editor("start_time", "Giờ bắt đầu")}/>
      </label>
      <label className="flex items-center gap-1"><Timer size={16}/>
        <input key={item.duration_minutes} inputMode="numeric" className="w-11 rounded-md border border-border bg-canvas px-1 py-1 text-right"
          {...editor("duration_minutes", "Thời lượng")}/>phút
      </label>
      <label className="flex items-center gap-1"><Wallet size={16}/>
        <input key={item.cost} inputMode="numeric" className="w-22 rounded-md border border-border bg-canvas px-1 py-1 text-right font-bold text-mint sm:w-26"
          {...editor("cost", "Chi phí")}/>đ
      </label>
    </div>
    {(!viewer || item.note) && <input maxLength={MAX_NOTE_LENGTH} key={item.note} className="h-6 w-full rounded-md border border-transparent bg-canvas px-2 text-[13px] text-ink hover:border-border focus:border-primary"
      placeholder="Thêm ghi chú nhanh..." {...editor("note", "Ghi chú")}/>}
    {invalid && <p id={"invalid-" + item.id} role="alert" className="text-xs text-danger">{invalid.message}</p>}
  </article>;
}
