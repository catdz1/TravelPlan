import { accountMismatchCode, expectedUserHeader } from "@/lib/session-identity";

export type User = { id: string; name: string; email: string | null; emailVerifiedAt: string | null; avatarUrl: string };
export type Session = { user: User | null; providers?: ("GOOGLE" | "FACEBOOK")[]; syncing?: true };
type Result = "ok" | "unauthorized" | "transient" | "mismatch";

const emptySession: Session = { user: null };
let session: Session = { user: null };
let epoch = 0;
let identity = 0;
let lifetime = new AbortController();
let flight: { identity: number; result: Promise<Result> } | undefined;
let channel: BroadcastChannel | undefined;
type Listener = (value: Session, clear: boolean) => void;
const listeners = new Set<Listener>();

export function observeSession(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const currentSession = () => session;
export const serverSession = () => emptySession;
export const sessionStamp = () => ({ epoch, identity, signal: lifetime.signal, userId: session.user?.id });
type Stamp = ReturnType<typeof sessionStamp>;

function publish(next: Session, boundary = false) {
  const clear = boundary || (!!session.user && session.user.id !== next.user?.id);
  if (clear) {
    identity++;
    lifetime.abort();
    lifetime = new AbortController();
  }
  epoch++;
  session = next;
  for (const listener of listeners) listener(next, clear);
}

function announce(user: User | null) {
  channel?.postMessage({ type: "account-changed", userId: user?.id ?? null });
}

export function changeSession(user: User | null) {
  publish({ providers: session.providers, user }, true);
  announce(user);
}

export function resyncSession(stamp: Stamp) {
  if (stamp.identity === identity) publish({ user: null, providers: session.providers, syncing: true }, true);
}

export function connectSessionChannel() {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return;
  const connection = channel = new BroadcastChannel("travelplan-account");
  connection.onmessage = ({ data }) => {
    if (data?.type !== "account-changed" || (data.userId !== null && typeof data.userId !== "string")) return;
    if (session.syncing || (session.user?.id ?? null) !== data.userId) resyncSession(sessionStamp());
  };
  return () => {
    connection.close();
    if (channel === connection) channel = undefined;
  };
}

export function expireSession(stamp: Stamp) {
  if (stamp.epoch === epoch) publish({ providers: session.providers, user: null }, true);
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
  if (stamp.epoch !== epoch) return "unauthorized";
  if (checkFirst) {
    const latest = await readSession(stamp.signal);
    if (stamp.epoch !== epoch) return "unauthorized";
    if (!latest.renew) {
      publish(latest.value);
      return latest.value.user ? "ok" : "unauthorized";
    }
  }
  if (stamp.epoch !== epoch) return "unauthorized";
  const response = await fetch("/api/auth/refresh", {
    method: "POST", cache: "no-store",
    headers: { "Content-Type": "application/json", ...(stamp.userId && { [expectedUserHeader]: stamp.userId }) },
    body: "{}", signal: AbortSignal.any([stamp.signal, AbortSignal.timeout(15000)]),
  });
  if (response.status === 409 && (await response.json().catch(() => null))?.code === accountMismatchCode) {
    resyncSession(stamp);
    return "mismatch";
  }
  if (response.status === 401 || response.status === 403) {
    expireSession(stamp);
    return "unauthorized";
  }
  if (!response.ok) return "transient";
  const { value } = await readSession(stamp.signal);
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

export async function withSessionLock<T>(run: () => Promise<T>): Promise<T> {
  return globalThis.navigator?.locks ? navigator.locks.request("travelplan-session", run) : run();
}

export async function recoverSession(stamp: Stamp, checkFirst = false): Promise<Result> {
  if (stamp.identity !== identity) return "mismatch";
  if (stamp.epoch !== epoch) return session.user ? "ok" : "unauthorized";
  if (flight?.identity !== stamp.identity) {
    const current = lockedRefresh(stamp, checkFirst).catch(() => "transient" as const).finally(() => {
      if (flight?.result === current) flight = undefined;
    });
    flight = { identity: stamp.identity, result: current };
  }
  const result = await flight.result;
  return result !== "unauthorized" && stamp.identity !== identity ? "mismatch" : result;
}

export async function loadSession(signal: AbortSignal) {
  const stamp = sessionStamp();
  const { value, renew } = await readSession(AbortSignal.any([signal, stamp.signal]));
  signal.throwIfAborted();
  if (stamp.epoch !== epoch) return session;
  if (renew || flight?.identity === stamp.identity) {
    if (await recoverSession(stamp, true) === "transient") throw new Error("Chưa thể làm mới phiên.");
    return session;
  }
  const discovered = !session.syncing && !!value.user && stamp.userId !== value.user.id;
  publish(value);
  if (discovered) announce(value.user);
  return session;
}
