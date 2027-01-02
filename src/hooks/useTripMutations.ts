"use client";

import { useTravelMutation, useTripState } from "./useTripState";

import { activityBody, patchResult, orderResult } from "@/lib/planner-retry";
import { api, ApiError, deleteVersioned } from "@/services/api";
import type { Activity, Trip, TravelState } from "@/types/travel";

// Chỉ đối chiếu thao tác đang thử lại. GET và lần ghi lại có thể cách nhau một lượt sửa khác.
async function recover<T>(retry: boolean, inspect: () => Promise<T | undefined>, write: () => Promise<T>) {
  if (!retry) return write();
  const saved = await inspect();
  if (saved) return saved;
  try {
    return await write();
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const latest = await inspect();
      if (latest) return latest;
    }
    throw error;
  }
}

function conflict() {
  return new ApiError(409, "Lịch trình đã thay đổi. Vui lòng tải lại trước khi lưu.");
}

export function useTripMutations() {
  const { id } = useTripState();
  function send<T>(path: string, method: string, value?: object) {
    if (!id) throw new Error("Vui lòng chọn chuyến đi.");
    const timed = path.startsWith("/notes") || path.startsWith("/checklist") ||
      (method === "POST" && (path === "/activities" || path === "/activities/batch"));
    return api<T>("trips/" + id + path, method, value, timed ? AbortSignal.timeout(30000) : undefined);
  }
  const service = {
    updateTrip: (t: Partial<Trip>) => send("", "PATCH", {
      title: t.title, destination: t.destination, departureCity: t.departure_city, startDate: t.start_date,
      endDate: t.end_date, totalBudget: t.total_budget, transportMode: t.transport_mode,
      estimatedDistanceKm: t.estimated_distance_km, coverImageUrl: t.cover_image_url,
    }),
    addActivityToDay: (a: Omit<Activity, "id" | "order_index" | "version"> & { beforeActivityId?: string; requestId: string }) =>
      send<Activity & { dayVersion: number }>("/activities", "POST", { ...activityBody(a), beforeActivityId: a.beforeActivityId, requestId: a.requestId }),
    updateActivity: ({ id, expectedVersion, patch, retry = false }: {
      id: string; expectedVersion: number; patch: Partial<Activity>; retry?: boolean;
    }) => recover(retry, async () => {
      const item = (await send<TravelState>("", "GET")).activities.find(a => a.id === id);
      const result = patchResult(item, expectedVersion, patch);
      if (result === "conflict") throw conflict();
      return result === "saved" ? item : undefined;
    }, () => send<Activity>("/activities/" + id, "PATCH", { ...activityBody(patch), expectedVersion })),
    removeActivity: (snapshot: Pick<Activity, "id" | "version">) => {
      if (!id) throw new Error("Vui lòng chọn chuyến đi.");
      return deleteVersioned<{ dayVersion: number }>("trips/" + id + "/activities", snapshot);
    },
    reorderDayActivities: ({ retry = false, ...body }: {
      dayId: string; ids: string[]; expectedDayVersion: number; retry?: boolean;
    }) => recover(retry, async () => {
      const state = await send<TravelState>("", "GET");
      const result = orderResult(state, body.dayId, body.expectedDayVersion, body.ids);
      if (result === "conflict") throw conflict();
      return result === "saved" ? { dayVersion: state.days.find(d => d.id === body.dayId)!.version } : undefined;
    }, () => send<{ dayVersion: number }>("/activities/reorder", "POST", body)),
    addPlacesBatchToDay: (body: { requestId: string; dayId: string; placeIds: string[]; startTime?: string }) => send("/activities/batch", "POST", body),
    addNote: (body: { content: string; requestId: string }) => send("/notes", "POST", body),
    updateNote: ({ id, ...body }: { id: string; content: string; expectedVersion: number }) =>
      send<{ content: string; version: number }>("/notes/" + id, "PATCH", body),
    removeNote: ({ id, expectedVersion }: { id: string; expectedVersion: number }) =>
      send("/notes/" + id, "DELETE", { expectedVersion }),
    addChecklistItem: (body: { label: string; requestId: string }) => send("/checklist", "POST", body),
    updateChecklistItem: ({ id, ...body }: { id: string; expectedVersion: number } & ({ label: string } | { isChecked: boolean })) =>
      send<{ label: string; isChecked: boolean; version: number }>("/checklist/" + id, "PATCH", body),
    removeChecklistItem: ({ id, expectedVersion }: { id: string; expectedVersion: number }) =>
      send("/checklist/" + id, "DELETE", { expectedVersion }),
  };
  return {
    updateTrip: useTravelMutation(service.updateTrip, "settings"),
    addActivityToDay: useTravelMutation(service.addActivityToDay, "activity", "always"),
    updateActivity: useTravelMutation(service.updateActivity, "activity", "always"),
    removeActivity: useTravelMutation(service.removeActivity, "activity", "always"),
    reorderDayActivities: useTravelMutation(service.reorderDayActivities, "activity", "always"),
    addPlacesBatchToDay: useTravelMutation(service.addPlacesBatchToDay, "activity", "always"),
    addNote: useTravelMutation(service.addNote, "packing", "always"),
    updateNote: useTravelMutation(service.updateNote, "packing", "always"),
    removeNote: useTravelMutation(service.removeNote, "packing", "always"),
    addChecklistItem: useTravelMutation(service.addChecklistItem, "packing", "always"),
    updateChecklistItem: useTravelMutation(service.updateChecklistItem, "packing", "always"),
    removeChecklistItem: useTravelMutation(service.removeChecklistItem, "packing", "always"),
  };
}
