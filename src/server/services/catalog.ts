import { normalizeSearch } from "@/lib/text-search";
import { haversineKm, validPoint } from "@/lib/geo";
import type { Prisma } from "@/generated/prisma/client";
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
// Mặc định vẫn trả đủ thông tin, kể cả khi xem /places/:slugOrId.
export const placeSummary = {
  id: true, slug: true, name: true, city: true, category: true, expenseCategory: true,
  rating: true, reviewCount: true, suggestedDuration: true, suggestedDurationMinutes: true,
  ticketPrice: true, images: true, lat: true, lng: true, dataStatus: true, sourceName: true,
  sourceUrl: true, sourceUpdatedAt: true, imageAttribution: true,
} satisfies Prisma.PlaceSelect;
type Summary = Prisma.PlaceGetPayload<{ select: typeof placeSummary }>;

export function tripPlaceDto(p: Row | Summary): Place & { slug: string } {
  return {
    id: p.id, slug: p.slug, name: p.name, city: p.city, category: labels[p.category],
    expense_category: toExpenseCategory(p.expenseCategory.toLowerCase() as ActivityCategory),
    rating: p.rating, review_count: p.reviewCount,
    suggested_duration: p.suggestedDuration, suggested_duration_minutes: p.suggestedDurationMinutes,
    ticket_price: p.ticketPrice, images: p.images, lat: p.lat, lng: p.lng,
    ...("description" in p && {
      full_address: p.fullAddress, open_hours: p.openHours, description: p.description, short_description: p.shortDescription,
      highlights: z.array(z.object({ title: z.string(), desc: z.string(), icon: z.string() })).parse(p.highlights),
      distance_from_center: p.distanceFromCenter, nearby_place_ids: p.nearbyPlaceIds,
    }),
  };
}

export function placeDto(p: Row | Summary) {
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

export async function places(url: URL, userId: string, suggestions = false, summary = false) {
  const { q, city, category, sort, slug, page, limit, ids, pageInfo, saved, expenseCategory, price, minPrice, maxPrice, lat, lng } = catalogQuery.parse(Object.fromEntries(url.searchParams));
  const codes = Object.keys(labels) as (keyof typeof labels)[];
  const code = codes.find(c => c === category || labels[c] === category);
  if (category && !code) throw new AuthError(400, "Danh mục không hợp lệ.");
  const ticketPrice = minPrice != null || maxPrice != null ? { gte: minPrice, lte: maxPrice }
    : [undefined, 0, { gte: 0, lt: 100_000 }, { gte: 100_000, lte: 500_000 }, { gt: 500_000 }, null][price ?? 0];
  const paginated = !ids && (pageInfo || suggestions);
  const db = getDb();
  const where: Prisma.PlaceWhereInput = {
    id: ids ? { in: ids } : undefined, expenseCategory, ticketPrice,
    favorites: saved ? { some: { userId } } : undefined,
    slug, city: city === centralRegion ? { in: centralCities } : city ? { equals: city, mode: "insensitive" } : undefined,
    category: code,
  };
  const orderBy: Prisma.PlaceOrderByWithRelationInput[] = [
    sort === "rating" ? { rating: { sort: "desc", nulls: "last" } } : sort === "price" ? { ticketPrice: "asc" } :
    sort === "duration" ? { suggestedDurationMinutes: "asc" } : sort === "name" ? { name: "asc" } :
    { reviewCount: { sort: "desc", nulls: "last" } }, { id: "asc" },
  ];
  const skip = ids ? 0 : (page - 1) * limit;
  const take = ids?.length ?? limit;
  const term = normalizeSearch(q ?? "");
  const select = summary ? placeSummary : undefined;
  let rows: Summary[];
  let total: number | undefined;
  if (term || sort === "distance") {
    // Lọc trên các trường tìm kiếm trước, rồi đọc dữ liệu một trang theo dạng phản hồi yêu cầu.
    const candidates = await db.place.findMany({ where, orderBy: sort === "distance" ? { id: "asc" } : orderBy, select: {
      id: true, name: true, city: true, fullAddress: true, shortDescription: true, category: true, lat: true, lng: true,
    } });
    const matches = candidates.filter(p => !term ||
      [p.name, p.city, p.fullAddress, p.shortDescription, labels[p.category]].some(v => normalizeSearch(v).includes(term)));
    if (lat != null && lng != null) {
      const distance = (p: typeof matches[number]) => validPoint(p) ? haversineKm({ lat, lng }, p) : Infinity;
      matches.sort((a, b) => distance(a) - distance(b));
    }
    total = matches.length;
    const keys = matches.slice(skip, skip + take).map(p => p.id);
    const records = await db.place.findMany({ where: { id: { in: keys } }, select });
    const byId = new Map(records.map(p => [p.id, p]));
    rows = keys.flatMap(id => byId.get(id) ?? []);
  } else {
    rows = await db.place.findMany({ where, orderBy, skip, take, select });
    if (paginated) total = await db.place.count({ where });
  }
  if (!paginated) return rows.map(placeDto);
  const cities = suggestions && page === 1 ? (await placeMeta()).cities : undefined;
  return { items: rows.map(placeDto), total, hasMore: skip + limit < (total ?? 0), cities };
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
