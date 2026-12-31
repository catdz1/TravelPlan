export type User = { id: string; name: string; email: string | null; emailVerifiedAt: string | null; avatarUrl: string };
export type Session = { user: User | null; providers?: ("GOOGLE" | "FACEBOOK")[] };
type Result = "ok" | "unauthorized" | "transient";

let session: Session = { user: null };
let epoch = 0;
let identity = 0;
let flight: Promise<Result> | undefined;
type Listener = (value: Session, clear: boolean) => void;
const listeners = new Set<Listener>();

export function observeSession(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const sessionStamp = () => ({ epoch, identity });
type Stamp = ReturnType<typeof sessionStamp>;

function publish(next: Session, boundary = false) {
  const clear = boundary || (!!session.user && session.user.id !== next.user?.id);
  if (clear) identity++;
  epoch++;
  session = next;
  for (const listener of listeners) listener(next, clear);
}

export function changeSession(user: User | null) {
  publish({ ...session, user }, true);
}

export function expireSession(stamp: Stamp) {
  if (stamp.epoch === epoch) changeSession(null);
}

async function readSession(signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(15000);
  const response = await fetch("/api/auth/me", {
    cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error("Không đọc được phiên.");
  const value: Session = await response.json();
  if (value.user !== null && !value.user?.id) throw new Error("Phản hồi phiên không hợp lệ.");
  return { value, renew: response.headers.has("X-Session-Renew") };
}

// Không dùng signal của một GET cho vòng làm mới chung của các request khác.
async function rotate(stamp: Stamp, checkFirst: boolean): Promise<Result> {
  if (checkFirst) {
    const latest = await readSession();
    if (stamp.epoch !== epoch) return "unauthorized";
    if (!latest.renew) {
      publish(latest.value);
      return latest.value.user ? "ok" : "unauthorized";
    }
  }
  if (stamp.epoch !== epoch) return "unauthorized";
  const response = await fetch("/api/auth/refresh", {
    method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
    body: "{}", signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401 || response.status === 403) {
    expireSession(stamp);
    return "unauthorized";
  }
  if (!response.ok) return "transient";
  const { value } = await readSession();
  if (stamp.epoch !== epoch) return "unauthorized";
  publish(value);
  return value.user ? "ok" : "unauthorized";
}

async function lockedRefresh(stamp: Stamp, checkFirst: boolean): Promise<Result> {
  if (!globalThis.navigator?.locks) return rotate(stamp, checkFirst);
  // Nếu phải đợi tab khác, kiểm tra cookie mới trước khi xoay tiếp.
  const name = "travelplan-session";
  return navigator.locks.request(name, { ifAvailable: true }, lock =>
    lock ? rotate(stamp, checkFirst) : navigator.locks.request(name, () => rotate(stamp, true)));
}

export async function recoverSession(stamp: Stamp, checkFirst = false): Promise<Result> {
  if (stamp.identity !== identity) return "unauthorized";
  if (stamp.epoch !== epoch) return session.user ? "ok" : "unauthorized";
  flight ??= lockedRefresh(stamp, checkFirst)
    .catch(() => "transient" as const)
    .finally(() => { flight = undefined; });
  const result = await flight;
  return stamp.identity === identity ? result : "unauthorized";
}

export async function loadSession(signal: AbortSignal) {
  const stamp = sessionStamp();
  const { value, renew } = await readSession(signal);
  signal.throwIfAborted();
  if (stamp.epoch !== epoch) return session;
  if (renew || flight) {
    if (await recoverSession(stamp, true) === "transient") throw new Error("Chưa thể làm mới phiên.");
    return { ...value, ...session };
  }
  if (session.user && session.user.id !== value.user?.id) publish(value);
  else session = value;
  return session;
}
