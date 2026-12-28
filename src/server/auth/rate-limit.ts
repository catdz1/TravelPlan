// Một tiến trình local. Khi chạy nhiều instance, chuyển sang Redis và chỉ tin IP từ proxy đã cấu hình.
const shared = globalThis as typeof globalThis & { authHits?: Map<string, number[]> };
const hits = shared.authHits ??= new Map<string, number[]>();
const windowMs = 15 * 60_000;
const limits = new Map([
  ["login", 10], ["register", 5], ["forgot-password", 4], ["reset-password", 5],
  ["resend-verification", 3], ["complete-profile", 5], ["refresh", 60],
]);
let nextSweep = 0;

export function rateLimit(ip: string, route: string, now = Date.now()) {
  const limit = limits.get(route);
  if (!limit) return { allowed: true };
  if (now >= nextSweep) {
    for (const [key, times] of hits) if (times[times.length - 1] <= now - windowMs) hits.delete(key);
    nextSweep = now + windowMs;
  }
  const key = route + ":" + ip;
  const recent = (hits.get(key) ?? []).filter(t => t > now - windowMs);
  if (recent.length >= limit) return { allowed: false };
  hits.set(key, [...recent, now]);
  return { allowed: true };
}
