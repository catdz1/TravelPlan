"use client";

import { Screen, Loading } from "@/components/layout/Screen";
import { useTripState } from "@/hooks/useTripState";
import { sharePreview } from "@/lib/selectors";
import { formatDate, formatDuration, formatCurrency } from "@/lib/format";

export default function Page() {
  const { data } = useTripState();
  if (!data) return <Loading />;
  const preview = sharePreview(data);
  return <Screen section="Lịch trình" title={data.trip.title} description="Thời lượng và chi phí dự kiến cho từng ngày."
    stats={[["Số ngày", preview.days.length], ["Hoạt động", data.activities.length], ["Điểm đến", preview.destinations]]}>
    {preview.days.map(day => <p key={day.id} className="flex justify-between gap-6 py-1">
      <strong>{formatDate(day.date, true)} · {day.title}</strong>
      <span>{formatDuration(day.durationMinutes)} · {formatCurrency(day.cost)}</span>
    </p>)}
  </Screen>;
}
