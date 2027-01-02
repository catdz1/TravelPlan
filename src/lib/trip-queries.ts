import type { MutationStatus, QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/services/api";
import { accountMismatchCode } from "./session-identity";

type UserId = string | undefined;
export type Change = "packing" | "activity" | "budget" | "settings" | "members";

// Workspace dùng danh sách /trips và tối đa một chi tiết /trips/:id.
export const tripKeys = {
  trips: (user: UserId) => ["trips", user] as const,
  workspace: (user: UserId) => ["workspace", user] as const,
  trip: (user: UserId, id: string) => [...tripKeys.workspace(user), id] as const,
  places: (params: string) => ["catalog", "places", params] as const,
  invitations: (user: UserId) => ["invitations", user] as const,
  writes: (user: UserId, id?: string) => ["trip-write", user, id] as const,
};

export function affectedKeys(user: UserId, id: string, change: Change) {
  const detail = tripKeys.trip(user, id);
  if (change === "members") return [detail, tripKeys.trips(user), tripKeys.invitations(user)];
  if (change === "settings") return [detail, tripKeys.trips(user)];
  return [detail];
}

export function refreshTrip(client: QueryClient, user: UserId, id: string, change: Change) {
  return Promise.all(affectedKeys(user, id, change).map(queryKey =>
    client.invalidateQueries({ queryKey, exact: queryKey[0] !== "invitations" })));
}

export function terminalError(error: unknown) {
  return error instanceof ApiError && ([401, 403, 404].includes(error.status) || error.code === accountMismatchCode);
}

export function canSync(busy: boolean, error: unknown) {
  return !busy && !terminalError(error) && !(error instanceof ApiError && error.status === 409);
}

// Một lần ghi bị từ chối vẫn cần người dùng gửi lại, nhưng không khóa đọc sau khi làm mới phiên.
export function blocksSyncAfterWrite(error: unknown) {
  return error instanceof ApiError && [403, 404, 409].includes(error.status);
}

export function budgetStatus(statuses: MutationStatus[]) {
  if (statuses.includes("pending")) return "saving";
  return statuses.includes("error") ? "failed" : "saved";
}
