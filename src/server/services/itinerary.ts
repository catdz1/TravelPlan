import type { TripMember, Trip } from "@/generated/prisma/client";
import type { Tx } from "../auth/session";
import { AuthError } from "../auth/guards";
import * as schema from "@/lib/validation/trip";
import { activityDto } from "./trips";
import { missing } from "./catalog";

async function checkPlace(tx: Tx, id?: string | null) {
  if (id && !await tx.place.count({ where: { id } })) throw missing();
}

async function setOrder(tx: Tx, tripId: string, dayId: string, ids: string[]) {
  for (const [i, id] of ids.entries()) {
    await tx.activity.update({ where: { id, dayId, day: { tripId } }, data: { orderIndex: i + 1 } });
  }
  return { ok: true };
}

export async function activities(tx: Tx, trip: Trip, action: string, input: unknown, id?: string) {
  const tripId = trip.id;
  if (id) {
    const where = { id, day: { tripId } };
    const item = await tx.activity.findUnique({ where });
    if (!item) throw missing();
    if (action === "PATCH") {
      const data = schema.patchActivity.parse(input);
      await checkPlace(tx, data.placeId);
      return activityDto(await tx.activity.update({ where, data }));
    }
    await tx.activity.delete({ where });
    const remaining = await tx.activity.findMany({
      where: { dayId: item.dayId, day: { tripId } }, orderBy: { orderIndex: "asc" }, select: { id: true },
    });
    return setOrder(tx, tripId, item.dayId, remaining.map(a => a.id));
  }
  const { dayId } = schema.addActivity.pick({ dayId: true }).strip().parse(input);
  const day = await tx.tripDay.findUnique({
    where: { tripId, id: dayId }, include: { activities: { orderBy: { orderIndex: "asc" } } },
  });
  if (!day) throw missing();
  const items = day.activities;
  if (action === "reorder") {
    const { ids } = schema.reorder.parse(input);
    if (ids.length !== items.length || items.some(a => !ids.includes(a.id))) {
      throw new AuthError(400, "Cần gửi đủ hoạt động của đúng ngày đã chọn.");
    }
    return setOrder(tx, tripId, dayId, ids);
  }
  if (action === "batch") {
    const { placeIds, startTime } = schema.batch.parse(input);
    const places = await tx.place.findMany({ where: { id: { in: placeIds } } });
    if (places.length !== placeIds.length) throw missing();
    const count = await tx.tripMember.count({ where: { tripId } });
    const last = items.at(-1);
    const [h, m] = (startTime ?? last?.startTime ?? "08:00").split(":").map(Number);
    let minute = h * 60 + m + (startTime ? 0 : last?.durationMinutes ?? 0);
    const data = placeIds.map((key, i) => {
      const p = places.find(row => row.id === key)!;
      if (minute >= 1440) throw new AuthError(400, "Không đủ giờ trong ngày. Hãy chọn giờ bắt đầu sớm hơn.");
      const time = [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, "0")).join(":");
      minute += p.suggestedDurationMinutes;
      return { ...schema.addActivity.parse({
        dayId, placeId: key, title: p.name, startTime: time, category: p.expenseCategory,
        durationMinutes: p.suggestedDurationMinutes, cost: p.ticketPrice * count,
      }), orderIndex: items.length + i + 1 };
    });
    return tx.activity.createMany({ data });
  }
  const data = schema.addActivity.parse(input);
  await checkPlace(tx, data.placeId);
  return activityDto(await tx.activity.create({ data: { ...data, orderIndex: items.length + 1 } }));
}

export async function packing(tx: Tx, member: TripMember, kind: string, method: string, input: unknown, id?: string) {
  const { userId, tripId } = member;
  if (kind === "notes") {
    if (!id) return tx.note.create({ data: { tripId, authorUserId: userId, ...schema.noteSchema.parse(input) } });
    const where = { id, tripId };
    return method === "DELETE" ? tx.note.delete({ where }) : tx.note.update({ where, data: schema.noteSchema.parse(input) });
  }
  if (!id) return tx.checklistItem.create({ data: { tripId, ...schema.checklistSchema.parse(input) } });
  const where = { id, tripId };
  return method === "DELETE" ? tx.checklistItem.delete({ where }) :
    tx.checklistItem.update({ where, data: schema.patchItem.parse(input) });
}
