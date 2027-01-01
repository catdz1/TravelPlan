import { centralCities, centralRegion, sourceLink } from "@/lib/place-info";
import type { Place as Row } from "@/generated/prisma/client";
import { z } from "zod";
import { catalogQuery, isoDay } from "@/lib/validation/trip";
import { toExpenseCategory } from "@/lib/category-theme";
import type { Place, ActivityCategory, Review } from "@/types/travel";
import { getDb } from "../db";
import { AuthError } from "../auth/guards";

const labels = { CULTURE: "Văn hóa", FOOD: "Ẩm thực", NATURE: "Thiên nhiên", SHOPPING: "Mua sắm", ENTERTAINMENT: "Giải trí" } as const;
export const missing = () => new AuthError(404, "Không tìm thấy dữ liệu yêu cầu.");
export function tripPlaceDto(p: Row): Place & { slug: string } {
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

export function placeDto(p: Row) {
  return {
    ...tripPlaceDto(p), dataStatus: p.dataStatus, sourceName: p.sourceName, sourceUrl: sourceLink(p.sourceUrl),
    sourceUpdatedAt: p.sourceUpdatedAt ? isoDay(p.sourceUpdatedAt) : null, imageAttribution: p.imageAttribution,
  };
}

export async function placeMeta() {
  const groups = await getDb().place.groupBy({ by: ["city", "category"], _count: { _all: true } });
  return {
    cities: [...new Set(groups.map(g => g.city))].sort((a, b) => a.localeCompare(b, "vi")),
    categories: [...new Set(groups.map(g => labels[g.category]))].sort((a, b) => a.localeCompare(b, "vi")),
    total: groups.reduce((sum, g) => sum + g._count._all, 0),
  };
}

export async function places(url: URL, userId: string, suggestions = false) {
  const { q, city, category, sort, slug, page, limit, ids, pageInfo, saved, expenseCategory, price } = catalogQuery.parse(Object.fromEntries(url.searchParams));
  const codes = Object.keys(labels) as (keyof typeof labels)[];
  const code = codes.find(c => c === category || labels[c] === category);
  if (category && !code) throw new AuthError(400, "Danh mục không hợp lệ.");
  const search = { contains: q, mode: "insensitive" } as const;
  const ticketPrice = [undefined, 0, { gte: 0, lt: 100_000 }, { gte: 100_000, lte: 500_000 }, { gt: 500_000 }][price ?? 0];
  const paginated = !ids && (pageInfo || suggestions);
  const rows = await getDb().place.findMany({
    where: {
      id: ids ? { in: ids } : undefined, expenseCategory, ticketPrice,
      favorites: saved ? { some: { userId } } : undefined,
      slug, city: city === centralRegion ? { in: centralCities } : city ? { equals: city, mode: "insensitive" } : undefined, category: code,
      OR: q ? [{ name: search }, { city: search }, { fullAddress: search },
        { category: { in: codes.filter(c => labels[c].toLowerCase().includes(q.toLowerCase())) } }] : undefined,
    },
    skip: ids ? 0 : (page - 1) * limit, take: ids?.length ?? (paginated ? limit + 1 : limit),
    orderBy: [sort === "rating" ? { rating: { sort: "desc", nulls: "last" } } : sort === "price" ? { ticketPrice: "asc" } :
      sort === "duration" ? { suggestedDurationMinutes: "asc" } : sort === "name" ? { name: "asc" } : { reviewCount: { sort: "desc", nulls: "last" } }, { id: "asc" }],
  });
  if (!paginated) return rows.map(placeDto);
  const cities = suggestions && page === 1 ? (await placeMeta()).cities : undefined;
  return { items: rows.slice(0, limit).map(placeDto), hasMore: rows.length > limit, cities };
}

export async function placeDetail(key: string) {
  const db = getDb();
  const p = await db.place.findFirst({ where: { OR: [{ id: key }, { slug: key }] }, include: { reviews: true } });
  if (!p) throw missing();
  const nearby = await db.place.findMany({ where: { id: { in: p.nearbyPlaceIds } } });
  return {
    place: placeDto(p), nearby_places: nearby.map(placeDto),
    reviews: p.reviews.map((r): Review => ({
      id: r.id, isSample: r.isSample, place_id: r.placeId, user_name: r.userName, user_avatar: r.userAvatar,
      date: isoDay(r.date), rating: r.rating, comment: r.comment,
    })),
  };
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
