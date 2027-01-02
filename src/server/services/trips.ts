import { CreateConflict, createHashKey } from "./create-request";
import { randomUUID } from "node:crypto";
import type { Prisma, Trip, TripMember, Activity } from "@/generated/prisma/client";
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
import { placeDto, placeSummary, tripPlaceDto, missing } from "./catalog";

const tripFields = {
  id: true, slug: true, title: true, destination: true, coverImageUrl: true, startDate: true,
  endDate: true, departureCity: true, totalBudget: true, transportMode: true, estimatedDistanceKm: true, shareAccess: true,
} satisfies Prisma.TripSelect;

const tripDto = (t: Prisma.TripGetPayload<{ select: typeof tripFields }>): TravelState["trip"] => ({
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
  const [rows, pendingInvitationsCount, destinations] = await Promise.all([
    db.tripMember.findMany({
      where: { userId: user.id, trip: { isTemplate: false } },
      orderBy: recentFirst.map(trip => ({ trip })),
      select: { role: true, trip: { select: { ...tripFields, _count: { select: { members: true, days: true } } } } },
    }),
    user.email && user.emailVerifiedAt ? db.tripInvitation.count({ where: {
      email: { equals: user.email, mode: "insensitive" }, status: "PENDING", expiresAt: { gt: new Date() },
    } }) : 0,
    db.$queryRaw<{ tripId: string; count: number }[]>`
      SELECT d."tripId", count(DISTINCT a."placeId")::int AS count
      FROM trip_members m JOIN trips t ON t.id = m."tripId"
      JOIN trip_days d ON d."tripId" = t.id JOIN activities a ON a."dayId" = d.id
      WHERE m."userId" = ${user.id} AND NOT t."isTemplate"
      GROUP BY d."tripId"`,
  ]);
  const counts = new Map(destinations.map(d => [d.tripId, d.count]));
  const trips = rows.map(({ trip, role }) => ({
    ...tripDto(trip), role, dayCount: trip._count.days, memberCount: trip._count.members,
    destinationCount: counts.get(trip.id) ?? 0,
    status: tripTiming(tripDto(trip)).status,
  }));
  const lastTripId = trips.find(t => t.id === user.lastTripId)?.id ?? null;
  return { trips, lastTripId, pendingInvitationsCount };
}

const financeFields = {
  ...tripFields,
  members: { orderBy: [{ joinedAt: "asc" }, { id: "asc" }], select: {
    id: true, role: true, userId: true, user: { select: { name: true, avatarUrl: true, email: true } },
  } },
  expenses: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: {
    id: true, version: true, date: true, category: true, amount: true, description: true,
    payerMemberId: true, status: true, participants: { select: { memberId: true } },
  } },
  settlements: { orderBy: [{ settledAt: "desc" }, { id: "asc" }], select: {
    id: true, fromMemberId: true, toMemberId: true, amount: true, settledAt: true,
  } },
} satisfies Prisma.TripSelect;

function visibleTrip({ tripId, userId, role }: TripMember) {
  return { id: tripId, isTemplate: false, members: { some: { userId, role } } };
}

function financeDto(t: Prisma.TripGetPayload<{ select: typeof financeFields }>, { tripId, userId, role }: TripMember) {
  return {
    members: t.members.map(m => ({
      id: m.id, trip_id: tripId, name: m.user.name, avatar_url: m.user.avatarUrl,
      email: role === "OWNER" || m.userId === userId ? m.user.email ?? "" : "",
      role: m.role.toLowerCase() as MemberRole, invite_status: "accepted", is_current_user: m.userId === userId,
    })),
    expenses: t.expenses.map(e => ({
      id: e.id, version: e.version, trip_id: tripId, date: isoDay(e.date), category: toExpenseCategory(e.category.toLowerCase() as ActivityCategory),
      amount: e.amount, description: e.description, payer_id: e.payerMemberId, participant_ids: e.participants.map(p => p.memberId),
      status: e.status === "PAID" ? "paid" : "pending",
    })),
    settlements: t.settlements.map(s => ({
      id: s.id, trip_id: tripId, from_member_id: s.fromMemberId, to_member_id: s.toMemberId,
      amount: s.amount, settled_at: s.settledAt.toISOString(),
    })),
  } satisfies Pick<TravelState, "members" | "expenses" | "settlements">;
}

export async function settlementState(member: TripMember, tx: Tx) {
  const t = await tx.trip.findUnique({ where: visibleTrip(member), select: tripFields });
  if (!t) throw missing();
  // Prisma có thể đọc các quan hệ song song trên cùng kết nối của transaction.
  const where = { tripId: t.id };
  const members = await tx.tripMember.findMany({ where, ...financeFields.members });
  const expenses = await tx.expense.findMany({ where, ...financeFields.expenses });
  const settlements = await tx.settlementRecord.findMany({ where, ...financeFields.settlements });
  return { trip: tripDto(t), ...financeDto({ ...t, members, expenses, settlements }, member) };
}

export async function tripDetail(member: TripMember, summary = false) {
  const db = getDb();
  const { tripId, role } = member;
  const t = await db.trip.findUnique({
    where: visibleTrip(member),
    select: {
      ...financeFields, shareToken: true,
      days: { orderBy: { dayNumber: "asc" }, include: { activities: { orderBy: { orderIndex: "asc" } } } },
      checklist: { orderBy: { createdAt: "asc" }, select: { id: true, version: true, label: true, isChecked: true } },
      notes: { orderBy: { createdAt: "asc" }, select: { id: true, version: true, content: true, createdAt: true } },
    },
  });
  if (!t) throw missing();
  const placeIds = new Set(t.days.flatMap(d => d.activities.flatMap(a => a.placeId ? [a.placeId] : [])));
  const places = placeIds.size ? await db.place.findMany({
    where: { id: { in: [...placeIds] } }, select: summary ? placeSummary : undefined,
  }) : [];
  return {
    version: 2, role, trip: {
      ...tripDto(t), share_url: role === "OWNER" && t.shareAccess === "PUBLIC" && t.shareToken
        ? appOrigin() + "/s/" + t.shareToken : "",
    }, reviews: [], places: places.map(summary ? placeDto : tripPlaceDto),
    days: t.days.map(d => ({ id: d.id, version: d.version, trip_id: tripId, day_number: d.dayNumber, title: d.title, date: isoDay(d.date) })),
    activities: t.days.flatMap(d => d.activities.map(activityDto)),
    notes: t.notes.map(n => ({ id: n.id, version: n.version, trip_id: tripId, content: n.content, created_at: n.createdAt.toISOString() })),
    checklist: t.checklist.map(i => ({ id: i.id, version: i.version, trip_id: tripId, label: i.label, is_checked: i.isChecked })),
    ...financeDto(t, member),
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
    // Dịch các ngày hiện có trong một câu lệnh, giữ ID, phiên bản và hoạt động.
    if (startDate !== isoDay(t.startDate)) {
      await tx.$executeRaw`UPDATE trip_days SET date = ${startDate}::date + ("dayNumber" - 1) WHERE "tripId" = ${tripId}`;
    }
    if (count > previousCount) {
      await tx.tripDay.createMany({ data: Array.from({ length: count - previousCount }, (_, index) => {
        const dayNumber = previousCount + index + 1;
        return { tripId, dayNumber, date: dbDate(shiftDay(startDate, dayNumber - 1)), title: "Ngày " + dayNumber };
      }) });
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
