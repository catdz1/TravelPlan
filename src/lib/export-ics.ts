import type { Activity, Day } from "@/types/travel";

const escapeText = (text: string) => text.replaceAll("\\", "\\\\").replace(/\r\n?|\n/g, "\\n").replace(/[,;]/g, "\\$&");
const stamp = (date: Date) => date.toISOString().slice(0, 19).replace(/[-:]/g, "");
const encoder = new TextEncoder();

function fold(line: string) {
  let bytes = 0, result = "";
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      result += "\r\n ";
      bytes = 1;
    }
    result += char;
    bytes += size;
  }
  return result;
}

export function exportIcs(days: Day[], activities: Activity[], now = new Date()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TravelPlan//Lich trinh//VI", "CALSCALE:GREGORIAN"];
  for (const activity of activities) {
    const day = days.find(d => d.id === activity.day_id);
    if (!day) throw new Error("Không tìm thấy ngày của hoạt động.");
    // Tính bằng UTC để cộng qua nửa đêm, xuất giờ địa phương không kèm Z.
    const start = new Date(day.date + "T" + activity.start_time + ":00Z");
    const end = new Date(start.valueOf() + activity.duration_minutes * 60000);
    lines.push("BEGIN:VEVENT", "UID:" + escapeText(activity.id) + "@travelplan.vn",
      "DTSTAMP:" + stamp(now) + "Z", "DTSTART:" + stamp(start), "DTEND:" + stamp(end),
      "SUMMARY:" + escapeText(activity.title), "DESCRIPTION:" + escapeText(activity.note), "END:VEVENT");
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
