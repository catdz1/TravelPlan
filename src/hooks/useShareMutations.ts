"use client";

import * as service from "@/services/shareService";
import { api } from "@/services/api";
import { useTripState, useTravelMutation } from "./useTripState";

export function useShareMutations() {
  const { demo, id } = useTripState();
  return {
    updateShareAccess: useTravelMutation(async (mode: "private" | "public" | "regenerate") => {
      if (demo) {
        if (mode !== "regenerate") await service.updateShareAccess(mode);
        return;
      }
      await api("trips/" + id + "/share", "PATCH", mode === "regenerate" ? { regenerate: true } : { access: mode.toUpperCase() });
    }),
    inviteMember: useTravelMutation(service.inviteMember),
    updateMemberRole: useTravelMutation(service.updateMemberRole),
    updateInviteStatus: useTravelMutation(service.updateInviteStatus),
    removeMember: useTravelMutation(service.removeMember),
  };
}
