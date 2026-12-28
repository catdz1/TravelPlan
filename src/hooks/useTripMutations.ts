"use client";

import * as local from "@/services/tripService";
import { useTravelMutation, useTripState } from "./useTripState";

import { api } from "@/services/api";
import type { Activity } from "@/types/travel";

function activity(a: Partial<Activity>) {
  return { title: a.title, cost: a.cost, category: a.category?.toUpperCase(), note: a.note,
    dayId: a.day_id, placeId: a.place_id, durationMinutes: a.duration_minutes, startTime: a.start_time };
}

export function useTripMutations() {
  const { id, demo, data } = useTripState();
  function send<T>(path: string, method: string, value?: object) {
    if (!id) throw new Error("Vui lòng chọn chuyến đi.");
    return api<T>("trips/" + id + path, method, value);
  }
  const remote: Pick<typeof local, Exclude<keyof typeof local, "getTripState" | "resetTrip">> = {
    updateTrip: t => send("", "PATCH", {
      title: t.title, destination: t.destination, departureCity: t.departure_city, startDate: t.start_date,
      endDate: t.end_date, totalBudget: t.total_budget, transportMode: t.transport_mode,
      estimatedDistanceKm: t.estimated_distance_km, coverImageUrl: t.cover_image_url,
    }),
    addActivityToDay: a => send("/activities", "POST", activity(a)),
    updateActivity: ({ id, patch }) => send("/activities/" + id, "PATCH", activity(patch)),
    removeActivity: key => send("/activities/" + key, "DELETE"),
    reorderDayActivities: body => send("/activities/reorder", "POST", body),
    addPlacesBatchToDay: body => send("/activities/batch", "POST", body),
    addNote: content => send("/notes", "POST", { content }),
    updateNote: ({ id, content }) => send("/notes/" + id, "PATCH", { content }),
    removeNote: key => send("/notes/" + key, "DELETE"),
    addChecklistItem: label => send("/checklist", "POST", { label }),
    updateChecklistItem: ({ id, label }) => send("/checklist/" + id, "PATCH", { label }),
    toggleChecklistItem: key => send("/checklist/" + key, "PATCH", { isChecked: !data?.checklist.find(i => i.id === key)?.is_checked }),
    removeChecklistItem: key => send("/checklist/" + key, "DELETE"),
  };
  const service = demo ? local : remote;
  return {
    updateTrip: useTravelMutation(service.updateTrip),
    addActivityToDay: useTravelMutation(service.addActivityToDay),
    updateActivity: useTravelMutation(service.updateActivity),
    removeActivity: useTravelMutation(service.removeActivity),
    reorderDayActivities: useTravelMutation(service.reorderDayActivities),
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
