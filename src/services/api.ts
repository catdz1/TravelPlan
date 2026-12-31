import type { listTrips } from "@/server/services/trips";

export type TripList = Awaited<ReturnType<typeof listTrips>>;
export const roles = { OWNER: "Chủ chuyến", EDITOR: "Biên tập", VIEWER: "Chỉ xem" };

type ErrorDetails = { code?: string; expenseId?: string | null; expenseVersion?: number | null; deleted?: boolean };

export class ApiError extends Error {
  constructor(public status: number, message: string, public details: ErrorDetails = {}) { super(message); }
  get code() { return this.details.code; }
}

export async function api<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/" + path, {
    method, signal, cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const value = await response.json();
  if (!response.ok) throw new ApiError(response.status, value.message || "Không thể tải dữ liệu.", value);
  return value;
}

export function deleteVersioned<T>(path: string, snapshot: { id: string; version: number }) {
  return api<T>(path + "/" + snapshot.id, "DELETE", { expectedVersion: snapshot.version });
}
