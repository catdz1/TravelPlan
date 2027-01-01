import { vietnamPlaces } from "./catalog-vietnam-data";
import { INITIAL_PLACES as places, INITIAL_REVIEWS as reviews } from "./catalog-data";
import { toActivityCategory } from "../src/lib/category-theme";
import type { ActivityCategory, PlaceCategory } from "../src/types/travel";
import type { ActivityCategory as DbActivity, PlaceCategory as DbPlace } from "../src/generated/prisma/client";

const categories = {
  accommodation: "ACCOMMODATION", food: "FOOD", transport: "TRANSPORT",
  sightseeing: "SIGHTSEEING", shopping: "SHOPPING",
} as const satisfies Record<ActivityCategory, DbActivity>;

const placesByCategory = {
  "Văn hóa": "CULTURE", "Ẩm thực": "FOOD", "Thiên nhiên": "NATURE",
  "Mua sắm": "SHOPPING", "Giải trí": "ENTERTAINMENT",
} as const satisfies Record<PlaceCategory, DbPlace>;

const date = (iso: string) => new Date(iso + "T00:00:00Z");

export const legacyPlaces = places.map(p => ({
  dataStatus: "DEMO" as const, sourceName: null, sourceUrl: null, sourceUpdatedAt: null, imageAttribution: null,
  id: p.id,
  slug: p.name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
  name: p.name, city: p.city, fullAddress: p.full_address,
  category: placesByCategory[p.category],
  expenseCategory: categories[toActivityCategory(p.expense_category)],
  rating: p.rating, reviewCount: p.review_count, openHours: p.open_hours,
  suggestedDuration: p.suggested_duration, suggestedDurationMinutes: p.suggested_duration_minutes,
  ticketPrice: p.ticket_price, description: p.description, shortDescription: p.short_description,
  highlights: p.highlights.map(h => ({ ...h })), images: p.images, lat: p.lat, lng: p.lng,
  distanceFromCenter: p.distance_from_center, nearbyPlaceIds: p.nearby_place_ids,
}));

export const catalog = [...legacyPlaces, ...vietnamPlaces];

export const catalogReviews = reviews.map(r => ({
  id: r.id, isSample: true, placeId: r.place_id, userId: null, userName: r.user_name,
  userAvatar: r.user_avatar, date: date(r.date), rating: r.rating, comment: r.comment,
}));
