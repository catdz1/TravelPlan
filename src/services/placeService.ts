import type { PlaceCategory } from "@/types/travel";
import { loadState } from "./storage";

export interface PlaceFilters {
  keyword?: string;
  category?: PlaceCategory;
  sort?: "rating" | "price" | "name" | "popular";
}

export async function getPlaces({ keyword = "", category, sort }: PlaceFilters = {}) {
  const query = keyword.trim().toLowerCase();
  const places = loadState().places.filter(p =>
    (!category || p.category === category) &&
    [p.name, p.city, p.full_address, p.category].some(t => t.toLowerCase().includes(query)));
  switch (sort) {
    case "name": return places.sort((a,b) => a.name.localeCompare(b.name, "vi"));
    case "rating": return places.sort((a,b) => b.rating - a.rating);
    case "price": return places.sort((a,b) => a.ticket_price - b.ticket_price);
    case "popular": return places.sort((a,b) => b.review_count - a.review_count);
    default: return places;
  }
}

export async function getPlaceById(id: string) {
  const { places } = loadState();
  return places.find(p => p.id === id) ?? null;
}

export const getReviews = async (id: string) => loadState().reviews.filter(r => r.place_id === id);

export async function getNearbyPlaces(id: string) {
  const { places } = loadState();
  const ids = places.find(p => p.id === id)?.nearby_place_ids ?? [];
  return ids.map(key => places.find(p => p.id === key)).filter(p => p !== undefined);
}
