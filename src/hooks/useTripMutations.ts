"use client";

import * as service from "@/services/tripService";
import { useTravelMutation } from "./useTripState";
import { useUiStore } from "@/store/useUiStore";

export function useTripMutations() {
  return {
    updateTrip: useTravelMutation(service.updateTrip),
    resetTrip: useTravelMutation(service.resetTrip),
    addActivityToDay: useTravelMutation(service.addActivityToDay),
    updateActivity: useTravelMutation(service.updateActivity),
    removeActivity: useTravelMutation(service.removeActivity),
    reorderDayActivities: useTravelMutation(service.reorderDayActivities),
    addPlacesBatchToDay: useTravelMutation(service.addPlacesBatchToDay, () => useUiStore.getState().clearCart()),
    addNote: useTravelMutation(service.addNote),
    updateNote: useTravelMutation(service.updateNote),
    removeNote: useTravelMutation(service.removeNote),
    addChecklistItem: useTravelMutation(service.addChecklistItem),
    updateChecklistItem: useTravelMutation(service.updateChecklistItem),
    toggleChecklistItem: useTravelMutation(service.toggleChecklistItem),
    removeChecklistItem: useTravelMutation(service.removeChecklistItem),
  };
}
