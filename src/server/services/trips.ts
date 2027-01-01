import { CreateConflict, createHashKey } from "./create-request";
import { randomUUID } from "node:crypto";
import type { Trip, TripMember, Activity } from "@/generated/prisma/client";
import type { TravelState, ActivityCategory, MemberRole } from "@/types/travel";
import { createTrip, patchTrip, tripSchema, covers, dayCount, dbDate, isoDay, shiftDay } from "@/lib/validation/trip";
import { toExpenseCategory } from "@/lib/category-theme";
import { addPlaces } from "./add-places";
import { tripTiming } from "@/lib/selectors";
import { recentFirst, rememberTrip } from "./workspace";
import { appOrigin } from "../env";
import { getDb } from "../db";
import { AuthError } from "../auth/guards";
import type { Tx } from "../auth/session";
import { tripPlaceDto, missing } from "./catalog";

const tripDto = (t: Trip): TravelState["trip"] => ({
  id: t.id, slug: t.slug, title: t.title, destination: t.destination, cover_image_url: t.coverImageUrl,
  start_date: isoDay(t.startDate), end_date: isoDay(t.endDate), departure_city: t.departureCity,
  total_budget: t.totalBudget, transport_mode: t.transportMode, estimated_distance_km: t.estimatedDistanceKm,
  share_access: t.shareAccess === "PUBLIC" ? "public" : "private", share_url: "",
});
export const activityDto = (a: Activity): TravelState["activities"][number] => ({
  id: a.id, version: a.version, title: a.title, day_id: a.dayId, place_id: a.placeId, order_index: a.orderIndex,
  start_time: a.startTime, duration_minutes: a.durationMinutes, note: a.note, cost: a.cost,
  category: a.category.toLowerCase() as ActivityCategory,
});

export async function listTrips(user: { id: string; email: string | null; emailVerifiedAt: Date | null; lastTripId: string | null }) {
  const db = getDb();
  const [rows, pendingInvitationsCount] = await Promise.all([
    db.tripMember.findMany({
      where: { userId: user.id, trip: { isTemplate: false } },
      orderBy: recentFirst.map(trip => ({ trip })),
      include: { trip: { include: { _count: { select: { members: true } },
        days: { select: { activities: { select: { placeId: true } } } },
      } } },
    }),
    user.email && user.emailVerifiedAt ? db.tripInvitation.count({ where: {
      email: { equals: user.email, mode: "insensitive" }, status: "PENDING", expiresAt: { gt: new Date() },
    } }) : 0,
  ]);
  const trips = rows.map(({ trip, role }) => ({
    ...tripDto(trip), role, dayCount: trip.days.length, memberCount: trip._count.members,
    destinationCount: new Set(trip.days.flatMap(d => d.activities.map(a => a.placeId)).filter(Boolean)).size,
    status: tripTiming(tripDto(trip)).status,
  }));
  const lastTripId = trips.find(t => t.id === user.lastTripId)?.id ?? null;
  return { trips, lastTripId, pendingInvitationsCount };
}

export async function tripDetail(member: TripMember, tx?: Tx) {
  const db = tx ?? getDb();
  const { tripId, role, userId } = member;
  const t = await db.trip.findUnique({
    where: { id: tripId, isTemplate: false, members: { some: { userId, role } } },
    include: {
      days: { orderBy: { dayNumber: "asc" }, include: { activities: { orderBy: { orderIndex: "asc" } } } },
      members: { orderBy: [{ joinedAt: "asc" }, { id: "asc" }], include: { user: { select: { name: true, avatarUrl: true, email: true } } } },
      checklist: { orderBy: { createdAt: "asc" } }, notes: { orderBy: { createdAt: "asc" } },
      expenses: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], include: { participants: true } },
      settlements: { orderBy: [{ settledAt: "desc" }, { id: "asc" }] },
    },
  });
  if (!t) throw missing();
  const placeIds = new Set(t.days.flatMap(d => d.activities.flatMap(a => a.placeId ? [a.placeId] : [])));
  const places = !tx && placeIds.size ? await db.place.findMany({ where: { id: { in: [...placeIds] } } }) : [];
  return {
    version: 2, role, trip: {
      ...tripDto(t), share_url: role === "OWNER" && t.shareAccess === "PUBLIC" && t.shareToken
        ? appOrigin() + "/s/" + t.shareToken : "",
    }, reviews: [], places: places.map(tripPlaceDto),
    days: t.days.map(d => ({ id: d.id, version: d.version, trip_id: tripId, day_number: d.dayNumber, title: d.title, date: isoDay(d.date) })),
    activities: t.days.flatMap(d => d.activities.map(activityDto)),
    members: t.members.map(m => ({
      id: m.id, trip_id: tripId, name: m.user.name, avatar_url: m.user.avatarUrl,
      email: role === "OWNER" || m.userId === userId ? m.user.email ?? "" : "",
      role: m.role.toLowerCase() as MemberRole, invite_status: "accepted", is_current_user: m.userId === userId,
    })),
    notes: t.notes.map(n => ({ id: n.id, version: n.version, trip_id: tripId, content: n.content, created_at: n.createdAt.toISOString() })),
    checklist: t.checklist.map(i => ({ id: i.id, version: i.version, trip_id: tripId, label: i.label, is_checked: i.isChecked })),
    expenses: t.expenses.map(e => ({
      id: e.id, version: e.version, trip_id: tripId, date: isoDay(e.date), category: toExpenseCategory(e.category.toLowerCase() as ActivityCategory),
      amount: e.amount, description: e.description, payer_id: e.payerMemberId, participant_ids: e.participants.map(p => p.memberId),
      status: e.status === "PAID" ? "paid" : "pending",
    })),
    settlements: t.settlements.map(s => ({
      id: s.id, trip_id: tripId, from_member_id: s.fromMemberId, to_member_id: s.toMemberId,
      amount: s.amount, settled_at: s.settledAt.toISOString(),
    })),
  } satisfies TravelState & { role: TripMember["role"] };
}

export async function newTrip(userId: string, input: unknown) {
  const { place, requestId, ...v } = createTrip.parse(input);
  return getDb().$transaction(async tx => {
    const { startDate, endDate } = v;
    const count = dayCount(startDate, endDate);
    const data = tripSchema.parse({
      departureCity: "Chưa xác định", transportMode: "Chưa xác định", totalBudget: 0,
      estimatedDistanceKm: 0, coverImageUrl: covers[0], ...v,
    });
    const key = { userId, requestId };
    const payloadHash = createHashKey({ ...data, place });
    // INSERT ON CONFLICT chờ giao dịch cùng khóa kết thúc trước khi đọc lại.
    const claim = await tx.tripRequest.createMany({ data: [{ ...key, payloadHash }], skipDuplicates: true });
    if (!claim.count) {
      const existing = await tx.tripRequest.findUniqueOrThrow({
        where: { userId_requestId: key }, include: { trip: { select: { id: true, slug: true } } },
      });
      if (existing.payloadHash !== payloadHash) throw new CreateConflict("IDEMPOTENCY_CONFLICT");
      if (!existing.trip) throw new CreateConflict("TRIP_DELETED");
      return existing.trip;
    }
    const trip = await tx.trip.create({
      data: {
        ...data, startDate: dbDate(startDate), endDate: dbDate(endDate),
        slug: "trip-" + randomUUID(), shareAccess: "PRIVATE", shareToken: null,
        members: { create: { userId, role: "OWNER" } },
        days: { create: Array.from({ length: count }, (_, index) => ({
          dayNumber: index + 1, date: dbDate(shiftDay(startDate, index)), title: "Ngày " + (index + 1),
        })) },
      }, select: { id: true, slug: true },
    });
    if (place) {
      const selected = await tx.place.findUnique({ where: { slug: place }, select: { id: true } });
      if (!selected) throw missing();
      const day = await tx.tripDay.findFirstOrThrow({ where: { tripId: trip.id, dayNumber: 1 }, select: { id: true } });
      await addPlaces(tx, trip.id, day.id, [], { placeIds: [selected.id] });
    }
    await tx.tripRequest.update({ where: { userId_requestId: key }, data: { tripId: trip.id } });
    await rememberTrip(tx, userId, trip.id);
    return trip;
  });
}

// Khóa theo chuyến để hai thao tác đồng thời không cùng lấy một vị trí cuối ngày.
export function writeTrip<T>(member: TripMember, run: (tx: Tx, trip: Trip) => Promise<T>) {
  return getDb().$transaction(async tx => {
    const { tripId, userId, role } = member;
    await tx.$queryRaw`SELECT id FROM trips WHERE id = ${tripId} FOR UPDATE`;
    const trip = await tx.trip.findFirst({ where: { id: tripId, isTemplate: false, members: { some: { userId, role } } } });
    if (!trip) throw missing();
    return run(tx, trip);
  });
}

export async function editTrip(tx: Tx, t: Trip, input: unknown) {
  const patch = patchTrip.parse(input);
  const startDate = patch.startDate ?? isoDay(t.startDate);
  const endDate = patch.endDate ?? isoDay(t.endDate);
  patchTrip.parse({ startDate, endDate });
  const tripId = t.id;
  if (startDate !== isoDay(t.startDate) || endDate !== isoDay(t.endDate)) {
    const count = dayCount(startDate, endDate);
    const previousCount = dayCount(isoDay(t.startDate), isoDay(t.endDate));
    if (count < previousCount) {
      const excess = { tripId, dayNumber: { gt: count } };
      if (await tx.tripDay.count({ where: { ...excess, activities: { some: {} } } })) {
        throw new AuthError(400, "Ngày bị cắt còn hoạt động. Hãy chuyển hoặc xóa hoạt động trước khi rút ngắn chuyến đi.");
      }
      await tx.tripDay.deleteMany({ where: excess });
    }
    // Khi ngày đi giữ nguyên, chỉ cần tạo thêm các ngày ở cuối.
    const first = startDate === isoDay(t.startDate) ? previousCount + 1 : 1;
    for (let dayNumber = first; dayNumber <= count; dayNumber++) {
      const date = dbDate(shiftDay(startDate, dayNumber - 1));
      await tx.tripDay.upsert({
        where: { tripId_dayNumber: { tripId, dayNumber } }, update: { date },
        create: { tripId, dayNumber, date, title: "Ngày " + dayNumber },
      });
    }
  }
  return tripDto(await tx.trip.update({ where: { id: tripId }, data: {
    ...patch, startDate: dbDate(startDate), endDate: dbDate(endDate),
  } }));
}

export async function deleteTrip(tx: Tx, t: Trip) {
  const tripId = t.id;
  await tx.settlementRecord.deleteMany({ where: { tripId } });
  await tx.expenseParticipant.deleteMany({ where: { tripId } });
  await tx.expense.deleteMany({ where: { tripId } });
  await tx.trip.delete({ where: { id: tripId } });
  return { ok: true };
}
