import type { Activity } from "@/types/travel";

type Timing = Partial<Pick<Activity, "start_time" | "duration_minutes">>;

export function interval({ start_time, duration_minutes }: Timing) {
  if (!start_time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(start_time) ||
      !duration_minutes || !Number.isSafeInteger(duration_minutes) || duration_minutes < 1) return;
  const [hour, minute] = start_time.split(":").map(Number);
  const start = hour * 60 + minute;
  return { start, end: start + duration_minutes };
}

// Đầu vào là một ngày theo thứ tự hiển thị. Khoảng giờ không bao gồm điểm kết thúc.
export function timeWarnings(items: Timing[]) {
  const spans = items.map(interval);
  return spans.map((span, index) => {
    const labels: string[] = [];
    if (!span) return labels;
    const previous = spans[index - 1];
    if (previous && span.start < previous.start) labels.push("Giờ đảo thứ tự");
    if (spans.some((other, i) => i !== index && other && span.start < other.end && other.start < span.end)) {
      labels.push("Trùng lịch");
    }
    if (span.end > 1440) labels.push("Vượt ngày");
    return labels;
  });
}
