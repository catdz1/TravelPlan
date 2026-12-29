import { useRef, useState } from "react";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, pointerWithin,
  useDroppable, useSensor, useSensors, type DragEndEvent, type CollisionDetection,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Clock, ListOrdered, Plus, Wallet } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { useDay } from "@/features/places/DaySelect";
import { useWorkspace } from "@/components/layout/Workspace";
import { useUiStore } from "@/store/useUiStore";
import { useTripMutations } from "@/hooks/useTripMutations";
import { acceptedMembers, daySummary } from "@/lib/selectors";
import { formatCurrency, formatDate, formatDuration } from "@/lib/format";
import { toActivityCategory } from "@/lib/category-theme";
import type { Activity, Place, TravelState } from "@/types/travel";
import { ActivityCard } from "./ActivityCard";
import { CustomActivity } from "./CustomActivity";
import { Suggestions } from "./Suggestions";
import { RoutePanel } from "./RoutePanel";

function DropZone({ number }: { number: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: "append" });
  return <div ref={setNodeRef} data-over={isOver}
    className="flex min-h-18 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border p-3 text-center text-xs text-muted data-[over=true]:border-primary data-[over=true]:bg-primary-soft">
    <Plus size={17} />Kéo thả địa điểm từ cột trái vào đây để thêm vào Ngày {number}
  </div>;
}

const collisions: CollisionDetection = args => {
  if (args.pointerCoordinates) return pointerWithin(args);
  return closestCenter(args);
};

function nextTime(last?: Activity) {
  if (!last) return "08:00";
  const [h,m] = last.start_time.split(":").map(Number);
  const minutes = Math.min(1439, h * 60 + m + last.duration_minutes);
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, "0")).join(":");
}

export function Planner({ data }: { data: TravelState }) {
  const { viewer } = useWorkspace();
  const day = useDay(data.days);
  const selectDay = useUiStore(s => s.selectDay);
  const toast = useUiStore(s => s.toast);
  const [keyword, setKeyword] = useState("");
  const search = keyword.trim().toLowerCase();
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<Activity>();
  const [deleting, setDeleting] = useState<Activity>();
  const [custom, setCustom] = useState(false);
  const [dragging, setDragging] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const { addActivityToDay, updateActivity, reorderDayActivities, removeActivity } = useTripMutations();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!day) return <p>Chuyến đi chưa có ngày nào.</p>;
  const { items, durationMinutes, cost } = daySummary(day.id, data.activities);
  const ids = items.map(a => a.id);
  const time = nextTime(items.at(-1));

  function add(place: Place, before?: string) {
    const index = before ? ids.indexOf(before) : -1;
    addActivityToDay.mutate({
      day_id: day.id, place_id: place.id, title: place.name, category: toActivityCategory(place.expense_category),
      start_time: index >= 0 ? nextTime(items[index - 1]) : time,
      duration_minutes: place.suggested_duration_minutes, note: "",
      cost: place.ticket_price * acceptedMembers(data.members).length,
    }, {
      onSuccess: item => {
        if (index >= 0) reorderDayActivities.mutate({ dayId: day.id, ids: arrayMove([...ids, item.id], ids.length, index) });
        toast("Đã thêm " + place.name + " vào Ngày " + day.day_number + ".");
        requestAnimationFrame(() => document.getElementById("activity-" + item.id)?.scrollIntoView({ block: "nearest" }));
      },
    });
  }

  function drop({ active, over }: DragEndEvent) {
    setDragging("");
    if (!over || active.id === over.id) return;
    if (active.data.current?.place) {
      add(active.data.current.place, String(over.id));
      return;
    }
    const from = ids.indexOf(String(active.id));
    const to = over.id === "append" ? ids.length - 1 : ids.indexOf(String(over.id));
    if (from >= 0 && to >= 0 && from !== to) {
      setSelected(null);
      reorderDayActivities.mutate({ dayId: day.id, ids: arrayMove(ids, from, to) });
    }
  }

  return <DndContext id="travelplan-itinerary" sensors={sensors} collisionDetection={collisions}
    onDragStart={({ active }) => setDragging(active.data.current?.label)}
    onDragEnd={drop} onDragCancel={() => setDragging("")}
    accessibility={{
      screenReaderInstructions: { draggable: "Nhấn phím cách để bắt đầu kéo, phím mũi tên để di chuyển, phím cách để thả và Escape để hủy." },
      announcements: {
        onDragStart: ({ active }) => "Đang kéo " + active.data.current?.label,
        onDragOver: ({ over }) => over ? "Đang ở " + (over.data.current?.label ?? "cuối ngày") : "Ngoài vùng thả",
        onDragEnd: ({ over }) => over ? "Đã thả hoạt động" : "Đã hủy",
        onDragCancel: () => "Đã hủy kéo thả",
      },
    }}>
    <div className={viewer ? "grid min-h-0 flex-1 grid-cols-2 gap-4" : "grid min-h-0 flex-1 gap-4 md:grid-cols-[2fr_3fr] lg:grid-cols-[minmax(265px,3fr)_minmax(370px,5fr)_minmax(0,4fr)]"}>
      {!viewer && <Suggestions places={data.places} add={add} create={() => setCustom(true)} />}
      <Card className="flex min-h-0 min-w-0 flex-col overflow-hidden">
        <div className="space-y-3 border-b border-border p-4">
          <h2 className="text-base font-semibold">Lịch trình theo ngày</h2>
          <input type="search" aria-label="Tìm hoạt động" placeholder="Tìm hoạt động" value={keyword} onChange={e => setKeyword(e.target.value)} className="w-full rounded-lg border border-border px-3 py-2"/>
          <div className="flex gap-1 overflow-x-auto rounded-lg bg-surface-low p-1">
            {data.days.map(d => <button key={d.id} aria-pressed={d.id === day.id}
              className="flex-1 rounded-md px-2 py-2 text-xs font-semibold whitespace-nowrap text-muted aria-pressed:bg-card aria-pressed:text-primary"
              onClick={() => { selectDay(d.id); setSelected(null); list.current?.scrollTo(0,0); }}>
              Ngày {d.day_number} ({formatDate(d.date,true)})
            </button>)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-soft p-3 text-xs text-primary">
            <span className="flex items-center gap-1"><ListOrdered size={16} />{items.length} hoạt động</span>
            <div className="flex items-center gap-1.5"><Clock size={16} /><span>Tổng thời gian<strong className="block">{formatDuration(durationMinutes)}</strong></span></div>
            <div className="flex items-center gap-1.5"><Wallet size={16} /><span>Chi phí ngày<strong className="block">{formatCurrency(cost)}</strong></span></div>
          </div>
        </div>
        <div ref={list} className="flex-1 space-y-3 overflow-y-auto p-3">
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            {items.map(item => <div key={item.id} className={search && ![item.title,item.note].join(" ").toLowerCase().includes(search) ? "opacity-40" : ""}>
              <ActivityCard item={item} edit={() => setEditing(item)} selected={selected === item.id} focus={() => setSelected(item.place_id ? item.id : null)}
                remove={() => setDeleting(item)} save={patch => updateActivity.mutate({ id: item.id, patch })} />
            </div>)}
          </SortableContext>
          {!viewer && <DropZone number={day.day_number} />}
        </div>
      </Card>
      <RoutePanel items={items} places={data.places} selected={selected} select={setSelected} />
    </div>
    <DragOverlay dropAnimation={null}>{dragging && <div className="rounded-xl border border-primary bg-card p-4 font-semibold text-primary shadow-md">{dragging}</div>}</DragOverlay>
    {editing && !viewer && <CustomActivity day={day} time={time} item={editing} close={() => setEditing(undefined)} />}
    {custom && !viewer && <CustomActivity day={day} time={time} close={() => setCustom(false)} />}
    {deleting && !viewer && <Modal open title="Xóa hoạt động" onClose={() => setDeleting(undefined)}>
      <p>Bạn muốn xóa “{deleting.title}” khỏi Ngày {day.day_number}?</p>
      <div className="mt-6 flex justify-end gap-4">
        <button onClick={() => setDeleting(undefined)}>Hủy</button>
        <Button className="bg-danger!" onClick={() => removeActivity.mutate(deleting.id, {
          onSuccess: () => { setDeleting(undefined); setSelected(null); toast("Đã xóa hoạt động."); },
        })}>Xác nhận xóa</Button>
      </div>
    </Modal>}
  </DndContext>;
}
