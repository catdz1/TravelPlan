"use client";

import * as service from "@/services/shareService";
import { useTravelMutation } from "./useTripState";

export function useShareMutations() {
  return {
    updateShareAccess: useTravelMutation(service.updateShareAccess),
    inviteMember: useTravelMutation(service.inviteMember),
    updateMemberRole: useTravelMutation(service.updateMemberRole),
    updateInviteStatus: useTravelMutation(service.updateInviteStatus),
    removeMember: useTravelMutation(service.removeMember),
  };
}
