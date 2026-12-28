import { isoDay } from "./validation/trip";

type Source = {
  title: string; coverImageUrl: string; destination: string; startDate: Date; endDate: Date;
  days: { dayNumber: number; date: Date; title: string;
    activities: { title: string; startTime: string; durationMinutes: number }[] }[];
};

// Chỉ liệt kê trường công khai ở từng cấp, kể cả khi đầu vào có thêm quan hệ riêng.
export function publicItinerary(t: Source) {
  return {
    title: t.title, coverImageUrl: t.coverImageUrl, destination: t.destination,
    startDate: isoDay(t.startDate), endDate: isoDay(t.endDate),
    days: t.days.map(d => ({
      dayNumber: d.dayNumber, title: d.title, date: isoDay(d.date),
      activities: d.activities.map(a => ({ title: a.title, startTime: a.startTime, durationMinutes: a.durationMinutes })),
    })),
  };
}
export type PublicItinerary = ReturnType<typeof publicItinerary>;
