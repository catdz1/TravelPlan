import { useOffline } from "@/hooks/useOffline";
import { MAX_ACTIVITIES_PER_DAY, activityLimitMessage } from "@/lib/validation/limits";
import { useRef, useState } from "react";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, pointerWithin,
  useDroppable, useSensor, useSensors, type DragEndEvent, type CollisionDetection,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Clock, ListOrdered, Plus, Wallet } from "lucide-react";
import { interval, timeWarnings } from "@/lib/activity-time";
import { usePlannerSave } from "./usePlannerSave";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { Modal, ModalCancel } from "@/components/ui/Modal";
import { useDay } from "@/features/places/DaySelect";
import { usePlannerPause, useWorkspace } from "@/components/layout/Workspace";
import { useUiStore } from "@/store/useUiStore";
import { useTripMutations } from "@/hooks/useTripMutations";
import { acceptedMembers, daySummary, duplicateActivityIds } from "@/lib/selectors";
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
  const span = last && interval(last);
  if (!span) return "08:00";
  const minutes = Math.min(1439, span.end);
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, "0")).join(":");
}

export function Planner({ data }: { data: TravelState }) {
  const offline = useOffline();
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
  const { save, status, message, retry, creating, rejected, dismissed, discardCreate } = usePlannerSave();
  usePlannerPause(!!dragging || status !== "saved" || !!editing || custom);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!day) return <p>Chuyến đi chưa có ngày nào.</p>;
  const { items, durationMinutes, cost } = daySummary(day.id, data.activities);
  const warnings = timeWarnings(items);
  const duplicates = duplicateActivityIds(items);
  const places = new Map(data.places.map(place => [place.id, place]));
  const ids = items.map(a => a.id);
  const time = nextTime(items.at(-1));

  function add(place: Place, before?: string) {
    if (items.length >= MAX_ACTIVITIES_PER_DAY) return toast(activityLimitMessage, "error");
    const index = before ? ids.indexOf(before) : -1;
    const body = {
        requestId: crypto.randomUUID(), beforeActivityId: before,
        day_id: day.id, place_id: place.id, title: place.name, category: toActivityCategory(place.expense_category),
        start_time: index >= 0 ? nextTime(items[index - 1]) : time,
        duration_minutes: place.suggested_duration_minutes, note: "",
        cost: (place.ticket_price ?? 0) * acceptedMembers(data.members).length,
    };
    save(async versions => {
      const item = await addActivityToDay.mutateAsync(body);
      versions.set("day:" + day.id, item.dayVersion);
      toast("Đã thêm " + place.name + " vào Ngày " + day.day_number + ".");
      requestAnimationFrame(() => document.getElementById("activity-" + item.id)?.scrollIntoView({ block: "nearest" }));
    }, { place, dayId: day.id });
  }

  function drop({ active, over }: DragEndEvent) {
    setDragging("");
    if (!over || active.id === over.id) return;
    if (active.data.current?.place) {
      add(active.data.current.place, over.id === "append" ? undefined : String(over.id));
      return;
    }
    const from = ids.indexOf(String(active.id));
    const to = over.id === "append" ? ids.length - 1 : ids.indexOf(String(over.id));
    reorder(from, to);
  }

  function reorder(from: number, to: number) {
    if (viewer || status !== "saved" || to >= ids.length) return;
    if (from >= 0 && to >= 0 && from !== to) {
      setSelected(null);
      const ordered = arrayMove(ids, from, to);
      save(async (versions, retry) => {
        const key = "day:" + day.id;
        const expectedDayVersion = Math.max(day.version, versions.get(key) ?? 0);
        const result = await reorderDayActivities.mutateAsync({ dayId: day.id, ids: ordered, expectedDayVersion, retry });
        versions.set(key, result.dayVersion);
      });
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
    <div className={`grid min-h-0 grid-cols-1 gap-3 lg:flex-1 lg:grid-rows-[minmax(0,1fr)] xl:gap-4 ${viewer
      ? "lg:grid-cols-2"
      : "lg:grid-cols-[minmax(280px,29fr)_minmax(380px,40fr)_minmax(0,31fr)]"}`}>
      {!viewer && <Suggestions disabled={status !== "saved"} add={add} create={() => items.length >= MAX_ACTIVITIES_PER_DAY ? toast(activityLimitMessage, "error") : setCustom(true)} />}
      <Card className="flex min-h-0 min-w-0 flex-col overflow-hidden">
        <div className="space-y-2.5 border-b border-border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-base font-bold">Lịch trình theo ngày</h2>
              {!viewer && <span role="status">
                <Badge tone={status === "failed" ? "error" : status === "saving" || offline || editing || custom || dismissed ? "info" : "success"}>
                  {status === "failed" ? "Lưu thất bại" : status === "saving" ? "Đang lưu..." : dismissed ? "Đã ngừng theo dõi" : offline ? "Ngoại tuyến" : editing || custom ? "Đang soạn" : "Đã lưu"}
                </Badge>
              </span>}
            </div>
            <Input type="search" aria-label="Tìm hoạt động" placeholder="Tìm hoạt động" value={keyword} onChange={e => setKeyword(e.target.value)}
              className="h-9 w-full bg-canvas text-[13px] sm:w-32 xl:w-40"/>
          </div>
          {!viewer && items.length >= MAX_ACTIVITIES_PER_DAY && <p role="alert" className="text-xs text-amber">{activityLimitMessage}</p>}
          {!viewer && status === "failed" && <div role="alert" className="flex flex-wrap items-center gap-2 text-xs text-danger">
            <span className="min-w-0 flex-1 wrap-anywhere">{message}</span>
            {!creating && <span>Tải lại trang sẽ bỏ thay đổi chưa lưu.</span>}
            {creating && !rejected && <span>Chưa rõ kết quả. Thử lại sẽ giữ nguyên ngày và vị trí cũ.</span>}
            {!rejected && <button className="font-semibold underline" onClick={retry}>Thử lại</button>}
            {creating && !rejected && creating.dayId !== day.id &&
              <button className="font-semibold underline" onClick={() => add(creating.place)}>
                Bỏ theo dõi và thêm vào cuối Ngày {day.day_number}
              </button>}
            {creating && <button className="font-semibold underline" onClick={discardCreate}>
              {rejected ? "Đóng" : "Bỏ theo dõi để tạo yêu cầu mới"}
            </button>}
            <button className="font-semibold underline" onClick={() => window.location.reload()}>Tải lại</button>
          </div>}
          <div className="flex gap-1 overflow-x-auto rounded-lg bg-surface-low p-1">
            {data.days.map(d => <button key={d.id} aria-pressed={d.id === day.id}
              className="flex-1 rounded-md px-1.5 py-1.5 text-[13px] font-semibold whitespace-nowrap text-ink aria-pressed:bg-card aria-pressed:text-primary"
              onClick={() => { selectDay(d.id); setSelected(null); list.current?.scrollTo(0,0); }}>
              Ngày {d.day_number} ({formatDate(d.date,true)})
            </button>)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-soft px-2 py-2 text-xs text-primary sm:px-3 sm:text-[13px]">
            <span className="flex items-center gap-1"><ListOrdered className="hidden sm:block" size={16} />{items.length} hoạt động</span>
            <div className="flex items-center gap-1.5"><Clock className="hidden sm:block" size={17} /><span>Tổng thời gian<strong className="block">{formatDuration(durationMinutes)}</strong></span></div>
            <div className="flex items-center gap-1.5"><Wallet className="hidden sm:block" size={17} /><span>Chi phí ngày<strong className="block">{formatCurrency(cost)}</strong></span></div>
          </div>
        </div>
        <div inert={status === "failed"} ref={list} className="min-h-0 space-y-2.5 p-2.5 lg:flex-1 lg:overflow-y-auto">
          {!items.length && <p className="py-2 text-center text-sm text-muted">Chưa có hoạt động trong ngày.</p>}
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            {items.map((item, index) => <div key={item.id} className={search && ![item.title,item.note].join(" ").toLowerCase().includes(search) ? "opacity-40" : ""}>
              <ActivityCard up={index && status === "saved" ? () => reorder(index, index - 1) : undefined}
                down={index < items.length - 1 && status === "saved" ? () => reorder(index, index + 1) : undefined}
                warnings={warnings[index]} item={item} place={item.place_id ? places.get(item.place_id) : undefined}
                duplicate={duplicates.has(item.id)} edit={() => setEditing(item)} selected={selected === item.id} focus={() => setSelected(item.place_id ? item.id : null)}
                remove={() => setDeleting({ ...item })} save={patch => save(async (versions, retry) => {
                  const expectedVersion = Math.max(item.version, versions.get(item.id) ?? 0);
                  const updated = await updateActivity.mutateAsync({ id: item.id, expectedVersion, patch, retry });
                  versions.set(item.id, updated.version);
                })} />
            </div>)}
          </SortableContext>
          {!viewer && <DropZone number={day.day_number} />}
        </div>
      </Card>
      <RoutePanel items={items} places={data.places} selected={selected} select={setSelected} />
    </div>
    <DragOverlay dropAnimation={null}>{dragging && <div className="rounded-xl border border-primary bg-card p-4 font-semibold text-primary shadow-md">{dragging}</div>}</DragOverlay>
    {editing && !viewer && <CustomActivity day={day} time={time} item={editing}
      retry={retry} saving={status === "saving"} failure={status === "failed" ? message : undefined} submit={patch => {
      save(async (_, retry) => {
        await updateActivity.mutateAsync({ id: editing.id, expectedVersion: editing.version, patch, retry });
        setEditing(undefined);
        toast("Đã cập nhật hoạt động.");
      });
    }} close={() => setEditing(undefined)} />}
    {custom && !viewer && <CustomActivity day={day} time={time}
      create={addActivityToDay.mutateAsync} close={() => setCustom(false)} />}
    {deleting && !viewer && <Modal open busy={status === "saving"} title="Xóa hoạt động" onClose={() => setDeleting(undefined)}>
      <p>Bạn muốn xóa “{deleting.title}” khỏi Ngày {day.day_number}?</p>
      <div className="mt-6 flex justify-end gap-4">
        <ModalCancel />
        <Button disabled={status !== "saved"} className="bg-danger!" onClick={() => {
          save(async versions => {
            const result = await removeActivity.mutateAsync(deleting).finally(() => setDeleting(undefined));
            versions.set("day:" + deleting.day_id, result.dayVersion);
            setSelected(null);
            toast("Đã xóa hoạt động.");
          });
        }}>Xác nhận xóa</Button>
      </div>
    </Modal>}
  </DndContext>;
}
