import { MAX_ACTIVITIES_PER_DAY, activityLimitMessage } from "@/lib/validation/limits";
import { CreateConflict, createHashKey } from "./create-request";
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

function checkCapacity(current: number, added: number) {
  if (current + added > MAX_ACTIVITIES_PER_DAY) throw new AuthError(400, activityLimitMessage);
}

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
        checkCapacity(target._count.activities, 1);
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
  const batch = action === "batch" ? schema.batch.parse(input) : undefined;
  const single = action === "activities" ? schema.addActivity.parse(input) : undefined;
  const body = batch ?? single;
  const operation = batch ? "BATCH" as const : "SINGLE" as const;
  const key = body && { tripId, userId, requestId: body.requestId };
  const fields = body && { ...body, tripId, operation };
  const payloadHash = fields ? (single ? "v2:" : "") + createHashKey(fields) : "";
  if (key) {
    const previous = await tx.activityRequest.findUnique({ where: { userId_tripId_requestId: key } });
    if (previous) {
      // Các yêu cầu đơn cũ đã lưu hash của ghi chú sau trim.
      const expectedHash = single && !previous.payloadHash.startsWith("v2:")
        ? createHashKey({ ...fields, note: single.note.trim() }) : payloadHash;
      if (previous.operation !== operation || previous.payloadHash !== expectedHash)
        throw new CreateConflict("IDEMPOTENCY_CONFLICT");
      if (batch) {
        const count = await tx.activity.count({ where: { id: { in: previous.activityIds }, day: { tripId } } });
        if (count !== previous.activityIds.length) throw new CreateConflict("ACTIVITY_DELETED");
        const original = await tx.tripDay.findUnique({ where: { id: dayId, tripId }, select: { version: true } });
        return { count, dayVersion: original?.version ?? null };
      }
      if (!previous.activityId) throw new CreateConflict("ACTIVITY_DELETED");
      const row = await tx.activity.findUniqueOrThrow({
        where: { id: previous.activityId, day: { tripId } }, include: { day: { select: { version: true } } },
      });
      return { ...activityDto(row), dayVersion: row.day.version };
    }
  }
  const dayVersion = order && await bumpDay(tx, tripId, dayId, order.expectedDayVersion);
  const day = await tx.tripDay.findUnique({
    where: { tripId, id: dayId }, include: { activities: { orderBy: { orderIndex: "asc" } } },
  });
  const conflict = () => new AuthError(409, "Vị trí chèn đã thay đổi. Hãy tải lại lịch trình.");
  if (!day) {
    if (single?.beforeActivityId) throw conflict();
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
  if (!key) throw missing();
  checkCapacity(items.length, batch?.placeIds.length ?? 1);
  const ledger = { ...key, operation, payloadHash };
  if (batch) {
    const { activityIds, ...result } = await addPlaces(tx, tripId, dayId, items, batch);
    await tx.activityRequest.create({ data: { ...ledger, activityIds } });
    return result;
  }
  if (!single) throw missing();
  const { beforeActivityId, requestId, ...data } = single;
  const activityId = createHash("sha256").update(JSON.stringify([tripId, dayId, userId, requestId])).digest("hex");
  if (await tx.activity.count({ where: { id: activityId } })) throw new CreateConflict("IDEMPOTENCY_CONFLICT");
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
  await tx.activityRequest.create({ data: { ...ledger, activityId } });
  return { ...activityDto(created), dayVersion: await bumpDay(tx, tripId, dayId) };
}

export async function packing(tx: Tx, member: TripMember, kind: string, method: string, input: unknown, id?: string) {
  const { userId, tripId } = member;
  const note = kind === "notes";
  const noteFields = { id: true, content: true, version: true };
  const itemFields = { id: true, label: true, isChecked: true, version: true };
  if (!id) {
    const body = note ? schema.createNote.parse(input) : schema.createChecklistItem.parse(input);
    const { requestId, ...data } = body;
    const key = { userId, tripId, requestId };
    const payloadHash = createHashKey({ kind, ...data });
    const previous = await tx.packingRequest.findUnique({ where: { userId_tripId_requestId: key } });
    if (previous) {
      if (previous.payloadHash !== payloadHash) throw new CreateConflict("IDEMPOTENCY_CONFLICT");
      const row = note && previous.noteId
        ? await tx.note.findUnique({ where: { tripId, id: previous.noteId }, select: noteFields })
        : !note && previous.itemId
          ? await tx.checklistItem.findUnique({ where: { tripId, id: previous.itemId }, select: itemFields })
          : null;
      if (!row) throw new CreateConflict("PACKING_DELETED");
      return row;
    }
    const row = "content" in data
      ? await tx.note.create({ data: { tripId, authorUserId: userId, ...data }, select: noteFields })
      : await tx.checklistItem.create({ data: { tripId, ...data }, select: itemFields });
    await tx.packingRequest.create({ data: { ...key, payloadHash, ...(note ? { noteId: row.id } : { itemId: row.id }) } });
    return row;
  }

  const where = { id, tripId };
  // Chỉ đọc thêm khi ghi thất bại để phân biệt bản cũ với dòng đã bị xóa.
  async function checked<T>(result: T | undefined) {
    if (!result) {
      const exists = note ? await tx.note.count({ where }) : await tx.checklistItem.count({ where });
      if (!exists) throw new AuthError(404, (note ? "Ghi chú" : "Vật dụng") + " đã bị xóa. Vui lòng tải lại.");
    }
    return requireVersion(result);
  }

  if (method === "DELETE") {
    const { expectedVersion: version } = schema.deleteVersion.parse(input);
    const match = { where: { ...where, version } };
    const { count } = note ? await tx.note.deleteMany(match) : await tx.checklistItem.deleteMany(match);
    await checked(count);
    return { id };
  }
  if (note) {
    const { expectedVersion: version, content } = schema.patchNote.parse(input);
    const [row] = await tx.note.updateManyAndReturn({
      where: { ...where, version }, data: { content, version: { increment: 1 } }, select: noteFields,
    });
    return checked(row);
  }
  const { expectedVersion: version, ...patch } = schema.patchItem.parse(input);
  const [row] = await tx.checklistItem.updateManyAndReturn({
    where: { ...where, version }, data: { ...patch, version: { increment: 1 } }, select: itemFields,
  });
  return checked(row);
}
