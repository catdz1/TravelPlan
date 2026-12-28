import type { Activity, TravelState, Trip } from "@/types/travel";
import { toActivityCategory } from "@/lib/category-theme";
import { acceptedMembers, daySummary } from "@/lib/selectors";
import { byId, loadState, resetDemoData, updateState } from "./storage";

export const getTripState = async () => loadState();
export const resetTrip = async () => resetDemoData();

export async function updateTrip(patch: Partial<Omit<Trip, "id" | "share_url" | "share_access">>) {
  return updateState(s => Object.assign(s.trip, patch));
}

type NewActivity = Omit<Activity, "id" | "order_index">;
function append(s: TravelState, data: NewActivity) {
  byId(s.days, data.day_id);
  if (data.place_id) byId(s.places, data.place_id);
  const order_index = daySummary(data.day_id, s.activities).items.length + 1;
  const item = { ...data, id: crypto.randomUUID(), order_index };
  s.activities.push(item);
  return item;
}

export async function addActivityToDay(data: NewActivity) {
  return updateState(s => append(s, data));
}

export async function updateActivity({ id, patch }: { id: string; patch: Partial<Omit<NewActivity, "day_id">> }) {
  return updateState(s => {
    if (patch.place_id) byId(s.places, patch.place_id);
    return Object.assign(byId(s.activities, id), patch);
  });
}

export async function removeActivity(id: string) {
  return updateState(s => {
    const item = byId(s.activities, id);
    s.activities = s.activities.filter(a => a.id !== id);
    daySummary(item.day_id, s.activities).items.forEach((a, i) => a.order_index = i + 1);
  });
}

export async function reorderDayActivities({ dayId, ids }: { dayId: string; ids: string[] }) {
  return updateState(s => {
    byId(s.days, dayId);
    const { items } = daySummary(dayId, s.activities);
    if (ids.length !== items.length || new Set(ids).size !== items.length)
      throw new Error("Danh sách hoạt động thiếu hoặc trùng.");
    ids.forEach((id, i) => byId(items, id).order_index = i + 1);
  });
}

export async function addPlacesBatchToDay({ dayId, placeIds, startTime }: {
  dayId: string; placeIds: string[]; startTime?: string;
}) {
  return updateState(s => {
    const last = daySummary(dayId, s.activities).items.at(-1);
    const [h, m] = (startTime ?? last?.start_time ?? "08:00").split(":").map(Number);
    let minute = h * 60 + m + (startTime ? 0 : last?.duration_minutes ?? 0);
    const count = acceptedMembers(s.members).length;
    return placeIds.map(id => {
      const place = byId(s.places, id);
      if (!(minute >= 0 && minute < 1440)) throw new Error("Giờ bắt đầu nằm ngoài ngày đã chọn.");
      const start_time = [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, "0")).join(":");
      minute += place.suggested_duration_minutes;
      return append(s, {
        day_id: dayId, place_id: id, title: place.name, start_time,
        duration_minutes: place.suggested_duration_minutes, cost: place.ticket_price * count,
        category: toActivityCategory(place.expense_category), note: "",
      });
    });
  });
}

export const addNote = async (content: string) => updateState(s => {
  const note = { id: crypto.randomUUID(), trip_id: s.trip.id, content, created_at: new Date().toISOString() };
  s.notes.push(note);
  return note;
});

export const updateNote = async ({ id, content }: { id: string; content: string }) =>
  updateState(s => Object.assign(byId(s.notes, id), { content }));

export const removeNote = async (id: string) => updateState(s => {
  s.notes = s.notes.filter(n => n.id !== id);
});

export const addChecklistItem = async (label: string) => updateState(s => {
  const item = { id: crypto.randomUUID(), trip_id: s.trip.id, label, is_checked: false };
  s.checklist.push(item);
  return item;
});

export const updateChecklistItem = async ({ id, label }: { id: string; label: string }) =>
  updateState(s => Object.assign(byId(s.checklist, id), { label }));

export const toggleChecklistItem = async (id: string) => updateState(s => {
  const item = byId(s.checklist, id);
  item.is_checked = !item.is_checked;
  return item;
});

export const removeChecklistItem = async (id: string) => updateState(s => {
  s.checklist = s.checklist.filter(i => i.id !== id);
});
