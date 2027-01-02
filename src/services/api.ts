import { currentSession, expireSession, recoverSession, resyncSession, sessionStamp } from "./session";
import { accountMismatchCode, accountMismatchMessage, expectedUserHeader } from "@/lib/session-identity";
import type { listTrips } from "@/server/services/trips";

export type TripList = Awaited<ReturnType<typeof listTrips>>;
export const roles = { OWNER: "Chủ chuyến", EDITOR: "Biên tập", VIEWER: "Chỉ xem" };

type ErrorDetails = { code?: string; expenseId?: string | null; expenseVersion?: number | null; deleted?: boolean };

export class ApiError extends Error {
  constructor(public status: number, message: string, public details: ErrorDetails = {}) { super(message); }
  get code() { return this.details.code; }
}

function mismatch() { return new ApiError(409, accountMismatchMessage, { code: accountMismatchCode }); }

export async function api<T>(path: string, method = "GET", data?: unknown, signal?: AbortSignal, placeView?: "summary"): Promise<T> {
  const stamp = sessionStamp();
  const protectedPath = !path.startsWith("auth/") && !path.startsWith("public/");
  const bound = protectedPath || path === "auth/complete-profile" || path === "auth/resend-verification";
  if (bound && currentSession().syncing) throw mismatch();
  const read = method === "GET" || method === "HEAD";
  const requestSignal = bound ? signal ? AbortSignal.any([signal, stamp.signal]) : stamp.signal : signal;
  async function request() {
    try {
      const result = await fetch("/api/" + path, {
        method, signal: requestSignal, cache: "no-store",
        headers: { "Content-Type": "application/json", ...(placeView && { "X-Place-View": placeView }),
          ...(bound && stamp.userId && { [expectedUserHeader]: stamp.userId }) }, body: JSON.stringify(data),
      });
      if (bound && stamp.signal.aborted) throw mismatch();
      return result;
    } catch (error) {
      if (bound && stamp.signal.aborted) throw mismatch();
      throw error;
    }
  }
  let response = await request();
  let error = !response.ok ? await response.json().catch(() => ({})) : null;
  function checkMismatch() {
    if (bound && error?.code === accountMismatchCode) {
      resyncSession(stamp);
      throw mismatch();
    }
    if (bound && stamp.signal.aborted) throw mismatch();
  }
  checkMismatch();
  if (protectedPath && response.status === 401) {
    signal?.throwIfAborted();
    const outcome = await recoverSession(stamp);
    const details = error ?? {};
    if (outcome === "mismatch") throw mismatch();
    if (outcome === "transient") {
      throw new ApiError(503, "Chưa thể làm mới phiên. Hãy thử lại trước khi đăng nhập lại.", details);
    }
    if (outcome !== "ok" || stamp.identity !== sessionStamp().identity)
      throw new ApiError(401, "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", details);
    if (!read) throw new ApiError(401, "Phiên đã được làm mới. Vui lòng xác nhận gửi lại.", details);
    signal?.throwIfAborted();
    const renewed = sessionStamp();
    response = await request();
    error = !response.ok ? await response.json().catch(() => ({})) : null;
    checkMismatch();
    if (response.status === 401) expireSession(renewed);
  }
  if (!response.ok) {
    throw new ApiError(response.status, error?.message || "Không thể tải dữ liệu.", error ?? {});
  }
  if (method === "HEAD" || response.status === 204) return undefined as T;
  try {
    const value = await response.json();
    if (bound && stamp.signal.aborted) throw mismatch();
    return value;
  } catch (error) {
    if (bound && stamp.signal.aborted) throw mismatch();
    throw error;
  }
}

export function deleteVersioned<T>(path: string, snapshot: { id: string; version: number }) {
  return api<T>(path + "/" + snapshot.id, "DELETE", { expectedVersion: snapshot.version });
}
