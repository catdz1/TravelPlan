import { SEED_DATA } from "../src/data/seed";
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

const { trip, places, reviews, days, activities } = SEED_DATA;
const tripId = "template-dn-ha-2027";
const templateId = (id: string) => `${tripId}-${id}`;
const date = (iso: string) => new Date(iso + "T00:00:00Z");

export const catalog = places.map(p => ({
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

export const catalogReviews = reviews.map(r => ({
  id: r.id, placeId: r.place_id, userId: null, userName: r.user_name,
  userAvatar: r.user_avatar, date: date(r.date), rating: r.rating, comment: r.comment,
}));

export const template = {
  id: tripId, slug: "da-nang-hoi-an-mau", isTemplate: true,
  shareAccess: "PRIVATE", shareToken: null,
  title: trip.title, coverImageUrl: trip.cover_image_url,
  startDate: date(trip.start_date), endDate: date(trip.end_date),
  destination: trip.destination, departureCity: trip.departure_city,
  totalBudget: trip.total_budget, transportMode: trip.transport_mode,
  estimatedDistanceKm: trip.estimated_distance_km,
} as const;

export const templateDays = days.map(d => ({
  id: templateId(d.id), tripId, dayNumber: d.day_number, date: date(d.date), title: d.title,
}));

export const templateActivities = activities.map(a => ({
  id: templateId(a.id), dayId: templateId(a.day_id), placeId: a.place_id,
  orderIndex: a.order_index, startTime: a.start_time, durationMinutes: a.duration_minutes,
  title: a.title, cost: a.cost, note: a.note, category: categories[a.category],
}));
