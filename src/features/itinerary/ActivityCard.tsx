import { useWorkspace } from "@/components/layout/Workspace";
import Link from "next/link";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Pencil, MapPinOff, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { categoryTheme } from "@/lib/category-theme";
import { useUiStore } from "@/store/useUiStore";
import type { Activity } from "@/types/travel";

type Fields = Pick<Activity, "duration_minutes" | "cost" | "note" | "start_time">;
interface Props {
  item: Activity;
  selected: boolean;
  focus: () => void;
  edit: () => void;
  remove: () => void;
  save: (patch: Partial<Fields>) => void;
}

export function ActivityCard({ item, selected, focus, edit, remove, save }: Props) {
  const { viewer, placeUrl } = useWorkspace();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ disabled: viewer, id: item.id, data: { label: item.title } });
  const toast = useUiStore(s => s.toast);
  const theme = categoryTheme[item.category];
  function commit(field: keyof Fields, input: HTMLInputElement) {
    let raw = input.value.trim();
    if (field === "cost" && /^\d{1,3}(\.\d{3})+$/.test(raw)) raw = raw.replaceAll(".", "");
    input.value = raw;
    if (raw === String(item[field])) return;
    if (field === "note") return save({ note: raw });
    if (field === "start_time") {
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) return save({ start_time: raw });
      toast("Nhập giờ từ 00:00 đến 23:59.", "error");
    } else {
      const number = Number(raw);
      if (raw && Number.isSafeInteger(number) && number >= (field === "cost" ? 0 : 1)) return save({ [field]: number });
      toast(field === "cost" ? "Chi phí phải là số nguyên không âm." : "Thời lượng phải là số phút nguyên dương.", "error");
    }
    input.value = String(item[field]);
  }
  function editor(field: keyof Fields, label: string) {
    return {
      readOnly: viewer,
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
    className={`rounded-xl border border-border bg-card p-3 data-[selected=true]:border-primary data-[selected=true]:bg-primary-soft ${item.place_id ? "cursor-pointer hover:border-primary" : ""}`}>
    <div className="flex items-start gap-2">
      {!viewer && <button ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={"Sắp xếp " + item.title}
        className="mt-1 touch-none cursor-grab! text-muted hover:text-primary active:cursor-grabbing!"><GripVertical size={18} /></button>}
      <button aria-label={"Xem trên bản đồ " + item.title} disabled={!item.place_id} onClick={focus}
        style={{ backgroundColor: theme.color }} className="grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold text-card">
        {item.order_index}
      </button>
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-start gap-2">
          <input key={item.start_time} className="w-15 rounded-lg border border-border bg-canvas px-1 py-1 text-center text-xs font-semibold tabular-nums"
            maxLength={5} {...editor("start_time", "Giờ bắt đầu")} />
          <h3 className="flex-1 pt-0.5 font-semibold wrap-anywhere">
            {item.place_id ? <Link className="hover:text-primary hover:underline" href={placeUrl(item.place_id)}>{item.title}</Link> : item.title}
          </h3>
          {!viewer && <button aria-label={"Sửa " + item.title} className="p-1 text-muted hover:text-primary" onClick={edit}><Pencil size={16}/></button>}
          {!viewer && <button aria-label={"Xóa " + item.title} className="p-1 text-muted hover:text-danger" onClick={remove}><Trash2 size={16} /></button>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <Badge className={theme.badge}>{theme.label}</Badge>
          <label><input key={item.duration_minutes} inputMode="numeric" className="w-12 rounded-md border border-border bg-card p-1 text-right text-text" {...editor("duration_minutes", "Thời lượng")} /> phút</label>
          <label><input key={item.cost} inputMode="numeric" className="w-22 rounded-md border border-border bg-card p-1 text-right font-semibold text-mint" {...editor("cost", "Chi phí")} /> đ</label>
          {!item.place_id && <span className="flex items-center gap-1"><MapPinOff size={16} />Không có tọa độ</span>}
        </div>
        <input key={item.note} className="w-full rounded-lg border border-border bg-canvas px-3 py-1.5 text-xs text-muted"
          placeholder="Thêm ghi chú nhanh..." {...editor("note", "Ghi chú")} />
      </div>
    </div>
  </article>;
}
