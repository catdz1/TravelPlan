"use client";

import { Screen, NavLink, Loading } from "@/components/layout/Screen";
import { useTripState } from "@/hooks/useTripState";
import { sharePreview, checklistProgress, tripTiming } from "@/lib/selectors";
import { formatDate, formatCurrency } from "@/lib/format";

export default function Page() {
  const { data } = useTripState();
  if (!data) return <Loading />;
  const preview = sharePreview(data);
  const { checked, total } = checklistProgress(data.checklist);
  const { status, daysUntilStart } = tripTiming(data.trip);
  const label = status === "completed" ? "Đã kết thúc" : status === "ongoing" ? "Đang diễn ra" : `Còn ${daysUntilStart} ngày`;
  return <Screen section="Tổng quan" title={data.trip.title} badge={label}
    description={`${data.trip.departure_city} → ${data.trip.destination} · ${formatDate(data.trip.start_date)} – ${formatDate(data.trip.end_date)}`}
    stats={[["Điểm đến", preview.destinations], ["Thành viên", preview.accepted], ["Đã chuẩn bị", checked + " / " + total], ["Chi phí dự kiến", formatCurrency(preview.estimatedCost)]]}>
    <NavLink href="/itinerary">Xem lịch trình</NavLink>
  </Screen>;
}
