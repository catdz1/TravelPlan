import type { Place as Row, Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { catalogQuery, isoDay } from "@/lib/validation/trip";
import { toExpenseCategory } from "@/lib/category-theme";
import type { Place, ActivityCategory, Review } from "@/types/travel";
import { getDb } from "../db";
import { AuthError } from "../auth/guards";

const labels = { CULTURE: "Văn hóa", FOOD: "Ẩm thực", NATURE: "Thiên nhiên", SHOPPING: "Mua sắm", ENTERTAINMENT: "Giải trí" } as const;
export const missing = () => new AuthError(404, "Không tìm thấy dữ liệu yêu cầu.");
export function placeDto(p: Row): Place & { slug: string } {
  return {
    id: p.id, slug: p.slug, name: p.name, city: p.city, category: labels[p.category],
    expense_category: toExpenseCategory(p.expenseCategory.toLowerCase() as ActivityCategory),
    rating: p.rating, review_count: p.reviewCount, full_address: p.fullAddress, open_hours: p.openHours,
    suggested_duration: p.suggestedDuration, suggested_duration_minutes: p.suggestedDurationMinutes,
    ticket_price: p.ticketPrice, description: p.description, short_description: p.shortDescription,
    highlights: z.array(z.object({ title: z.string(), desc: z.string(), icon: z.string() })).parse(p.highlights),
    images: p.images, lat: p.lat, lng: p.lng, distance_from_center: p.distanceFromCenter, nearby_place_ids: p.nearbyPlaceIds,
  };
}

export async function places(url: URL) {
  const { q, city, category, sort } = catalogQuery.parse(Object.fromEntries(url.searchParams));
  const codes = Object.keys(labels) as (keyof typeof labels)[];
  const code = codes.find(c => c === category || labels[c] === category);
  if (category && !code) throw new AuthError(400, "Danh mục không hợp lệ.");
  const search = { contains: q, mode: "insensitive" } as const;
  const rows = await getDb().place.findMany({
    where: {
      city: city ? { equals: city, mode: "insensitive" } : undefined, category: code,
      OR: q ? [{ name: search }, { city: search }, { fullAddress: search },
        { category: { in: codes.filter(c => labels[c].toLowerCase().includes(q.toLowerCase())) } }] : undefined,
    },
    orderBy: sort === "rating" ? { rating: "desc" } : sort === "price" ? { ticketPrice: "asc" } :
      sort === "duration" ? { suggestedDurationMinutes: "asc" } : sort === "name" ? { name: "asc" } : { reviewCount: "desc" },
  });
  return rows.map(placeDto);
}

export async function placeDetail(key: string) {
  const db = getDb();
  const p = await db.place.findFirst({ where: { OR: [{ id: key }, { slug: key }] }, include: { reviews: true } });
  if (!p) throw missing();
  const nearby = await db.place.findMany({ where: { id: { in: p.nearbyPlaceIds } } });
  return {
    place: placeDto(p), nearby_places: nearby.map(placeDto),
    reviews: p.reviews.map((r): Review => ({
      id: r.id, place_id: r.placeId, user_name: r.userName, user_avatar: r.userAvatar,
      date: isoDay(r.date), rating: r.rating, comment: r.comment,
    })),
  };
}

const templateFields = {
  id: true, title: true, slug: true, coverImageUrl: true, destination: true, departureCity: true,
  startDate: true, endDate: true, totalBudget: true, transportMode: true, estimatedDistanceKm: true,
  days: { orderBy: { dayNumber: "asc" }, select: {
    dayNumber: true, date: true, title: true,
    activities: { orderBy: { orderIndex: "asc" }, select: {
      title: true, orderIndex: true, placeId: true, category: true, cost: true, durationMinutes: true, startTime: true,
    } },
  } },
} satisfies Prisma.TripSelect;

export async function templates() {
  const rows = await getDb().trip.findMany({ where: { isTemplate: true }, select: templateFields });
  return rows.map(t => ({ ...t, startDate: isoDay(t.startDate), endDate: isoDay(t.endDate),
    days: t.days.map(d => ({ ...d, date: isoDay(d.date) })) }));
}
export async function template(slug: string, db: Prisma.TransactionClient = getDb()) {
  const t = await db.trip.findUnique({ where: { slug, isTemplate: true }, select: templateFields });
  if (!t) throw missing();
  return { ...t, startDate: isoDay(t.startDate), endDate: isoDay(t.endDate),
    days: t.days.map(d => ({ ...d, date: isoDay(d.date) })) };
}

export async function favorites(userId: string) {
  return (await getDb().favoritePlace.findMany({
    where: { userId }, include: { place: true }, orderBy: { createdAt: "desc" },
  })).map(f => placeDto(f.place));
}

export async function toggleFavorite(userId: string, placeId: string) {
  return getDb().$transaction(async tx => {
    if (!await tx.place.count({ where: { id: placeId } })) throw missing();
    const data = { userId, placeId };
    const removed = await tx.favoritePlace.deleteMany({ where: data });
    if (!removed.count) await tx.favoritePlace.create({ data });
    return { favorite: !removed.count };
  });
}
