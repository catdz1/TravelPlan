"use client";

import { useTravelMutation, useTripState } from "./useTripState";

import { api } from "@/services/api";
import type { Activity, Trip } from "@/types/travel";

function activity(a: Partial<Activity>) {
  return { title: a.title, cost: a.cost, category: a.category?.toUpperCase(), note: a.note,
    dayId: a.day_id, placeId: a.place_id, durationMinutes: a.duration_minutes, startTime: a.start_time };
}

export function useTripMutations() {
  const { id, data } = useTripState();
  function send<T>(path: string, method: string, value?: object) {
    if (!id) throw new Error("Vui lòng chọn chuyến đi.");
    return api<T>("trips/" + id + path, method, value);
  }
  const service = {
    updateTrip: (t: Partial<Trip>) => send("", "PATCH", {
      title: t.title, destination: t.destination, departureCity: t.departure_city, startDate: t.start_date,
      endDate: t.end_date, totalBudget: t.total_budget, transportMode: t.transport_mode,
      estimatedDistanceKm: t.estimated_distance_km, coverImageUrl: t.cover_image_url,
    }),
    addActivityToDay: (a: Omit<Activity, "id" | "order_index" | "version"> & { beforeActivityId?: string; requestId?: string }) =>
      send<Activity>("/activities", "POST", { ...activity(a), beforeActivityId: a.beforeActivityId, requestId: a.requestId }),
    updateActivity: ({ id, expectedVersion, patch }: { id: string; expectedVersion: number; patch: Partial<Activity> }) =>
      send<Activity>("/activities/" + id, "PATCH", { ...activity(patch), expectedVersion }),
    removeActivity: (key: string) => send("/activities/" + key, "DELETE"),
    reorderDayActivities: (body: { dayId: string; ids: string[] }) => send("/activities/reorder", "POST", body),
    addPlacesBatchToDay: (body: { dayId: string; placeIds: string[]; startTime?: string }) => send("/activities/batch", "POST", body),
    addNote: (content: string) => send("/notes", "POST", { content }),
    updateNote: ({ id, content }: { id: string; content: string }) => send("/notes/" + id, "PATCH", { content }),
    removeNote: (key: string) => send("/notes/" + key, "DELETE"),
    addChecklistItem: (label: string) => send("/checklist", "POST", { label }),
    updateChecklistItem: ({ id, label }: { id: string; label: string }) => send("/checklist/" + id, "PATCH", { label }),
    toggleChecklistItem: (key: string) => send("/checklist/" + key, "PATCH", { isChecked: !data?.checklist.find(i => i.id === key)?.is_checked }),
    removeChecklistItem: (key: string) => send("/checklist/" + key, "DELETE"),
  };
  return {
    updateTrip: useTravelMutation(service.updateTrip),
    addActivityToDay: useTravelMutation(service.addActivityToDay, undefined, "always"),
    updateActivity: useTravelMutation(service.updateActivity, undefined, "always"),
    removeActivity: useTravelMutation(service.removeActivity, undefined, "always"),
    reorderDayActivities: useTravelMutation(service.reorderDayActivities, undefined, "always"),
    addPlacesBatchToDay: useTravelMutation(service.addPlacesBatchToDay),
    addNote: useTravelMutation(service.addNote),
    updateNote: useTravelMutation(service.updateNote),
    removeNote: useTravelMutation(service.removeNote),
    addChecklistItem: useTravelMutation(service.addChecklistItem),
    updateChecklistItem: useTravelMutation(service.updateChecklistItem),
    toggleChecklistItem: useTravelMutation(service.toggleChecklistItem),
    removeChecklistItem: useTravelMutation(service.removeChecklistItem),
  };
}
