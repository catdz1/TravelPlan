import { orderDiff } from "@/lib/order-diff";
import { bumpDay, requireVersion } from "./version";
import { createHash } from "node:crypto";
import type { TripMember, Trip } from "@/generated/prisma/client";
import type { Tx } from "../auth/session";
import { AuthError } from "../auth/guards";
import * as schema from "@/lib/validation/trip";
import { addPlaces } from "./add-places";
import { activityDto } from "./trips";
import { missing } from "./catalog";

async function checkPlace(tx: Tx, id?: string | null) {
  if (id && !await tx.place.count({ where: { id } })) throw missing();
}

async function setOrder(tx: Tx, tripId: string, dayId: string,
  current: { id: string; orderIndex: number }[], ids: string[]) {
  for (const { id, orderIndex } of orderDiff(current, ids)) {
    await tx.activity.update({ where: { id, dayId, day: { tripId } }, data: { orderIndex } });
  }
}

async function closeGap(tx: Tx, tripId: string, dayId: string) {
  const remaining = await tx.activity.findMany({
    where: { dayId, day: { tripId } }, orderBy: { orderIndex: "asc" }, select: { id: true, orderIndex: true },
  });
  await setOrder(tx, tripId, dayId, remaining, remaining.map(a => a.id));
  return bumpDay(tx, tripId, dayId);
}

export async function activities(tx: Tx, trip: Trip, action: string, input: unknown, id: string | undefined, userId: string) {
  const tripId = trip.id;
  if (id) {
    const where = { id, day: { tripId } };
    if (action === "PATCH") {
      const { expectedVersion, dayId, ...patch } = input && typeof input === "object" && "dayId" in input
        ? schema.moveActivity.parse(input) : { ...schema.patchActivity.parse(input), dayId: undefined };
      await checkPlace(tx, patch.placeId);
      const match = { ...where, version: expectedVersion };
      const oldDay = dayId && requireVersion(await tx.activity.findUnique({
        where: match, select: { dayId: true },
      })).dayId;
      let orderIndex: number | undefined;
      if (dayId && oldDay !== dayId) {
        const target = await tx.tripDay.findUnique({
          where: { id: dayId, tripId }, select: { _count: { select: { activities: true } } },
        });
        if (!target) throw missing();
        orderIndex = target._count.activities + 1;
      }
      const [updated] = await tx.activity.updateManyAndReturn({
        where: match, data: { ...patch, dayId, orderIndex, version: { increment: 1 } },
      });
      const item = activityDto(requireVersion(updated));
      if (!oldDay || oldDay === dayId) return item;
      return { ...item, previousDayVersion: await closeGap(tx, tripId, oldDay),
        dayVersion: await bumpDay(tx, tripId, item.day_id) };
    }
    const { expectedVersion } = schema.deleteVersion.parse(input);
    const item = await tx.activity.findUnique({ where, select: { dayId: true } });
    const { count } = await tx.activity.deleteMany({ where: { ...where, version: expectedVersion } });
    requireVersion(count);
    return { ok: true, dayVersion: await closeGap(tx, tripId, requireVersion(item).dayId) };
  }
  const { dayId } = schema.addActivity.pick({ dayId: true }).strip().parse(input);
  const order = action === "reorder" ? schema.reorder.parse(input) : undefined;
  const dayVersion = order && await bumpDay(tx, tripId, dayId, order.expectedDayVersion);
  const day = await tx.tripDay.findUnique({
    where: { tripId, id: dayId }, include: { activities: { orderBy: { orderIndex: "asc" } } },
  });
  const conflict = () => new AuthError(409, "Vị trí chèn đã thay đổi. Hãy tải lại lịch trình.");
  if (!day) {
    if (action === "activities" && schema.addActivity.parse(input).beforeActivityId) throw conflict();
    throw missing();
  }
  const items = day.activities;
  if (order) {
    const { ids } = order;
    if (ids.length !== items.length || items.some(a => !ids.includes(a.id))) {
      throw new AuthError(400, "Cần gửi đủ hoạt động của đúng ngày đã chọn.");
    }
    await setOrder(tx, tripId, dayId, items, ids);
    return { ok: true, dayVersion };
  }
  if (action === "batch") return addPlaces(tx, tripId, dayId, items, input);
  const { beforeActivityId, requestId, ...data } = schema.addActivity.parse(input);
  // writeTrip đã khóa chuyến. Kiểm tra lần gửi lại trước cả khi đích chèn đã bị xóa.
  const activityId = requestId && createHash("sha256")
    .update(JSON.stringify([tripId, dayId, userId, requestId])).digest("hex");
  const existing = activityId && items.find(item => item.id === activityId);
  if (existing) return { ...activityDto(existing), dayVersion: day.version };
  const index = beforeActivityId ? items.findIndex(item => item.id === beforeActivityId) : items.length;
  if (index < 0) throw conflict();
  await checkPlace(tx, data.placeId);
  if (index < items.length) {
    await tx.activity.updateMany({
      where: { dayId, day: { tripId }, orderIndex: { gte: items[index].orderIndex } },
      data: { orderIndex: { increment: 1 } },
    });
  }
  const created = await tx.activity.create({ data: { ...data, id: activityId, orderIndex: index + 1 } });
  return { ...activityDto(created), dayVersion: await bumpDay(tx, tripId, dayId) };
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
