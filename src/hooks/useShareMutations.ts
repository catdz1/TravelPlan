"use client";

import { api } from "@/services/api";
import { useTripState, useTravelMutation } from "./useTripState";

export function useShareMutations() {
  const { id } = useTripState();
  return {
    updateShareAccess: useTravelMutation(async (mode: "private" | "public" | "regenerate") => {
      await api("trips/" + id + "/share", "PATCH", mode === "regenerate" ? { regenerate: true } : { access: mode.toUpperCase() });
    }, "settings"),
  };
}
