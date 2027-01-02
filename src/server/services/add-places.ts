import { bumpDay } from "./version";
import type { Tx } from "../auth/session";
import { AuthError } from "../auth/guards";
import * as schema from "@/lib/validation/trip";
import { missing } from "./catalog";

export async function addPlaces(tx: Tx, tripId: string, dayId: string,
  items: { startTime: string; durationMinutes: number }[], input: { placeIds: string[]; startTime?: string }) {
  const { placeIds, startTime } = input;
  const places = await tx.place.findMany({
    where: { id: { in: placeIds } },
    select: { id: true, name: true, expenseCategory: true, suggestedDurationMinutes: true, ticketPrice: true },
  });
  if (places.length !== placeIds.length) throw missing();
  const byId = new Map(places.map(p => [p.id, p]));
  const count = await tx.tripMember.count({ where: { tripId } });
  const last = items.at(-1);
  const [h, m] = (startTime ?? last?.startTime ?? "08:00").split(":").map(Number);
  let minute = h * 60 + m + (startTime ? 0 : last?.durationMinutes ?? 0);
  const data = placeIds.map((key, i) => {
    const p = byId.get(key)!;
    if (minute >= 1440) throw new AuthError(400, "Không đủ giờ trong ngày. Hãy chọn giờ bắt đầu sớm hơn.");
    const time = [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, "0")).join(":");
    minute += p.suggestedDurationMinutes;
    return { ...schema.activityFields.parse({
      dayId, placeId: key, title: p.name, startTime: time, category: p.expenseCategory,
      durationMinutes: p.suggestedDurationMinutes, cost: (p.ticketPrice ?? 0) * count,
    }), orderIndex: items.length + i + 1 };
  });
  const rows = await tx.activity.createManyAndReturn({ data, select: { id: true } });
  return { activityIds: rows.map(row => row.id), count: rows.length, dayVersion: await bumpDay(tx, tripId, dayId) };
}
