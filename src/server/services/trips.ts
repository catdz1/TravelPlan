import { randomUUID } from "node:crypto";
import type { Trip, TripMember, Activity } from "@/generated/prisma/client";
import type { TravelState, ActivityCategory, MemberRole } from "@/types/travel";
import { createTrip, patchTrip, tripSchema, covers, dayCount, dbDate, isoDay, shiftDay } from "@/lib/validation/trip";
import { toExpenseCategory } from "@/lib/category-theme";
import { tripTiming } from "@/lib/selectors";
import { appOrigin } from "../env";
import { getDb } from "../db";
import { AuthError } from "../auth/guards";
import type { Tx } from "../auth/session";
import { template, placeDto, missing } from "./catalog";

const tripDto = (t: Trip): TravelState["trip"] => ({
  id: t.id, slug: t.slug, title: t.title, destination: t.destination, cover_image_url: t.coverImageUrl,
  start_date: isoDay(t.startDate), end_date: isoDay(t.endDate), departure_city: t.departureCity,
  total_budget: t.totalBudget, transport_mode: t.transportMode, estimated_distance_km: t.estimatedDistanceKm,
  share_access: t.shareAccess === "PUBLIC" ? "public" : "private", share_url: "",
});
export const activityDto = (a: Activity): TravelState["activities"][number] => ({
  id: a.id, title: a.title, day_id: a.dayId, place_id: a.placeId, order_index: a.orderIndex,
  start_time: a.startTime, duration_minutes: a.durationMinutes, note: a.note, cost: a.cost,
  category: a.category.toLowerCase() as ActivityCategory,
});

export async function listTrips(user: { id: string; email: string | null; emailVerifiedAt: Date | null }) {
  const db = getDb();
  const [rows, pendingInvitationsCount] = await Promise.all([
    db.tripMember.findMany({
      where: { userId: user.id, trip: { isTemplate: false } }, orderBy: { trip: { startDate: "asc" } },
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
  return { trips, pendingInvitationsCount };
}

export async function tripDetail(member: TripMember, tx?: Tx) {
  const db = tx ?? getDb();
  const { tripId, role, userId } = member;
  const [t, places] = await Promise.all([
    db.trip.findUnique({
      where: { id: tripId, isTemplate: false, members: { some: { userId, role } } },
      include: {
        days: { orderBy: { dayNumber: "asc" }, include: { activities: { orderBy: { orderIndex: "asc" } } } },
        members: { orderBy: [{ joinedAt: "asc" }, { id: "asc" }], include: { user: { select: { name: true, avatarUrl: true, email: true } } } },
        checklist: { orderBy: { createdAt: "asc" } }, notes: { orderBy: { createdAt: "asc" } },
        expenses: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], include: { participants: true } }, settlements: true,
      },
    }), tx ? [] : db.place.findMany(),
  ]);
  if (!t) throw missing();
  return {
    version: 2, role, trip: {
      ...tripDto(t), share_url: role === "OWNER" && t.shareAccess === "PUBLIC" && t.shareToken
        ? appOrigin() + "/s/" + t.shareToken : "",
    }, reviews: [], places: places.map(placeDto),
    days: t.days.map(d => ({ id: d.id, trip_id: tripId, day_number: d.dayNumber, title: d.title, date: isoDay(d.date) })),
    activities: t.days.flatMap(d => d.activities.map(activityDto)),
    members: t.members.map(m => ({
      id: m.id, trip_id: tripId, name: m.user.name, avatar_url: m.user.avatarUrl,
      email: role === "OWNER" || m.userId === userId ? m.user.email ?? "" : "",
      role: m.role.toLowerCase() as MemberRole, invite_status: "accepted", is_current_user: m.userId === userId,
    })),
    notes: t.notes.map(n => ({ id: n.id, trip_id: tripId, content: n.content, created_at: n.createdAt.toISOString() })),
    checklist: t.checklist.map(i => ({ id: i.id, trip_id: tripId, label: i.label, is_checked: i.isChecked })),
    expenses: t.expenses.map(e => ({
      id: e.id, trip_id: tripId, date: isoDay(e.date), category: toExpenseCategory(e.category.toLowerCase() as ActivityCategory),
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
  const v = createTrip.parse(input);
  return getDb().$transaction(async tx => {
    const source = v.templateSlug ? await template(v.templateSlug, tx) : null;
    const { startDate } = v;
    const count = source ? source.days.length : dayCount(startDate, v.endDate!);
    if (count < 1 || count > 30) throw new AuthError(400, "Chuyến đi cần từ 1 đến 30 ngày.");
    const endDate = shiftDay(startDate, count - 1);
    const data = tripSchema.parse({
      title: v.title ?? source?.title, destination: v.destination ?? source?.destination,
      departureCity: v.departureCity ?? source?.departureCity ?? "Chưa xác định",
      transportMode: v.transportMode ?? source?.transportMode ?? "Chưa xác định",
      totalBudget: v.totalBudget ?? source?.totalBudget ?? 0, startDate, endDate,
      estimatedDistanceKm: v.estimatedDistanceKm ?? source?.estimatedDistanceKm ?? 0,
      coverImageUrl: v.coverImageUrl ?? source?.coverImageUrl ?? covers[0],
    });
    return tx.trip.create({
      data: {
        ...data, startDate: dbDate(startDate), endDate: dbDate(endDate),
        slug: "trip-" + randomUUID(), shareAccess: "PRIVATE", shareToken: null,
        members: { create: { userId, role: "OWNER" } },
        days: { create: Array.from({ length: count }, (_, index) => {
          const day = source?.days[index];
          return {
            dayNumber: index + 1, date: dbDate(shiftDay(startDate, index)), title: day?.title ?? "Ngày " + (index + 1),
            activities: day ? { create: day.activities } : undefined,
          };
        }) },
      }, select: { id: true, slug: true },
    });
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
  if (patch.startDate || patch.endDate) {
    const count = dayCount(startDate, endDate);
    const excess = { tripId, dayNumber: { gt: count } };
    if (await tx.tripDay.count({ where: { ...excess, activities: { some: {} } } })) {
      throw new AuthError(400, "Ngày bị cắt còn hoạt động. Hãy chuyển hoặc xóa hoạt động trước khi rút ngắn chuyến đi.");
    }
    await tx.tripDay.deleteMany({ where: excess });
    for (let dayNumber = 1; dayNumber <= count; dayNumber++) {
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
