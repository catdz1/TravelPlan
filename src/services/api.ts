import { expireSession, recoverSession, sessionStamp } from "./session";
import type { listTrips } from "@/server/services/trips";

export type TripList = Awaited<ReturnType<typeof listTrips>>;
export const roles = { OWNER: "Chủ chuyến", EDITOR: "Biên tập", VIEWER: "Chỉ xem" };

type ErrorDetails = { code?: string; expenseId?: string | null; expenseVersion?: number | null; deleted?: boolean };

export class ApiError extends Error {
  constructor(public status: number, message: string, public details: ErrorDetails = {}) { super(message); }
  get code() { return this.details.code; }
}

export async function api<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal, placeView?: "summary"): Promise<T> {
  const stamp = sessionStamp();
  const protectedPath = !path.startsWith("auth/") && !path.startsWith("public/");
  const read = method === "GET" || method === "HEAD";
  const request = () => fetch("/api/" + path, {
    method, signal, cache: "no-store", headers: { "Content-Type": "application/json", ...(placeView && { "X-Place-View": placeView }) }, body: JSON.stringify(data),
  });
  let response = await request();
  if (protectedPath && response.status === 401) {
    signal?.throwIfAborted();
    const outcome = await recoverSession(stamp);
    const details = (await response.json().catch(() => null)) ?? {};
    if (outcome === "transient") {
      throw new ApiError(503, "Chưa thể làm mới phiên. Hãy thử lại trước khi đăng nhập lại.", details);
    }
    if (outcome !== "ok" || stamp.identity !== sessionStamp().identity)
      throw new ApiError(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", details);
    if (!read) throw new ApiError(401, "Phiên đã được làm mới. Vui lòng xác nhận gửi lại.", details);
    signal?.throwIfAborted();
    const renewed = sessionStamp();
    response = await request();
    if (response.status === 401) expireSession(renewed);
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new ApiError(response.status, error?.message || "Không thể tải dữ liệu.", error ?? {});
  }
  if (method === "HEAD" || response.status === 204) return undefined as T;
  const value = await response.json();
  if (protectedPath && stamp.identity !== sessionStamp().identity)
    throw new ApiError(401, "Phiên đăng nhập đã thay đổi.");
  return value;
}

export function deleteVersioned<T>(path: string, snapshot: { id: string; version: number }) {
  return api<T>(path + "/" + snapshot.id, "DELETE", { expectedVersion: snapshot.version });
}
