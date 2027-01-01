import type { PlaceDataStatus } from "@/generated/prisma/enums";
import { formatCurrency } from "./format";

export function statusLabel(status?: PlaceDataStatus) {
  if (status === "VERIFIED") return "Đã xác minh";
  if (status === "REFERENCE") return "Tham khảo";
  return "Dữ liệu mẫu";
}

export function sourceLink(url?: string | null) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const parsed = new URL(url);
    return parsed.username || parsed.password ? null : parsed.href;
  } catch { return null; }
}

export const ticketLabel = (price: number | null) =>
  price == null ? "Chưa cập nhật giá" : price === 0 ? "Miễn phí" : formatCurrency(price);

export const reviewLabel = (rating: number | null, count: number | null) =>
  rating && count ? `${rating.toLocaleString("vi-VN")}/5 · ${count.toLocaleString("vi-VN")} lượt đánh giá` : "Chưa có đánh giá";

export const centralRegion = "Đà Nẵng – Hội An";
export const centralCities = ["Đà Nẵng", "Hội An"];
export function regions(cities: string[]) {
  if (!centralCities.every(city => cities.includes(city))) return cities;
  return cities.filter(city => city !== "Hội An").map(city => city === "Đà Nẵng" ? centralRegion : city);
}
