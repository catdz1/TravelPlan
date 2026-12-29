import type { listTrips } from "@/server/services/trips";

export type Dashboard = Awaited<ReturnType<typeof listTrips>>;
export const roles = { OWNER: "Chủ chuyến", EDITOR: "Biên tập", VIEWER: "Chỉ xem" };

export async function api<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch("/api/" + path, {
    method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.message || "Không thể tải dữ liệu.");
  return value;
}
