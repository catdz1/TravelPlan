import type { Activity, TravelState } from "@/types/travel";
import { daySummary } from "./selectors";

export function activityBody(a: Partial<Activity>) {
  return { title: a.title?.trim(), cost: a.cost, category: a.category?.toUpperCase(), note: a.note,
    dayId: a.day_id, placeId: a.place_id, durationMinutes: a.duration_minutes, startTime: a.start_time };
}

export function patchResult(current: Activity | undefined, expected: number, patch: Partial<Activity>) {
  if (!current || current.version < expected) return "conflict";
  if (current.version === expected) return "retry";
  const saved = activityBody(current);
  const target = activityBody(patch);
  const fields = Object.keys(target) as (keyof typeof target)[];
  return fields.every(key => target[key] === undefined || target[key] === saved[key]) ? "saved" : "conflict";
}

export function orderResult(state: Pick<TravelState, "days" | "activities">, dayId: string, expected: number, ids: string[]) {
  const day = state.days.find(d => d.id === dayId);
  if (!day || day.version < expected) return "conflict";
  if (day.version === expected) return "retry";
  const { items } = daySummary(dayId, state.activities);
  return items.length === ids.length && items.every((item, i) => item.id === ids[i]) ? "saved" : "conflict";
}
