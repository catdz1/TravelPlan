import { validPoint, type Point } from "./geo";
import type { Activity, BudgetKpi, CategoryBreakdown, ChecklistItem, Expense, Member, Place, TravelState, Trip, TripStatus } from "@/types/travel";
import { activityCategories, toExpenseCategory } from "./category-theme";

export function tripTiming(trip: Trip, today = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh",
}).format(new Date())) {
  const status: TripStatus = today < trip.start_date ? "upcoming" : today > trip.end_date ? "completed" : "ongoing";
  const daysUntilStart = Math.max(0, (Date.parse(trip.start_date) - Date.parse(today)) / 86400000);
  return { status, daysUntilStart };
}

export const acceptedMembers = (members: Member[]) => members.filter(m => m.invite_status === "accepted");
export const totalDestinations = (items: Activity[]) => new Set(items.map(a => a.place_id).filter(Boolean)).size;
export const estimatedCost = (items: Activity[]) => items.reduce((sum, a) => sum + a.cost, 0);
export const isPaid = (expense: Expense) => expense.status === "paid";
export const totalSpent = (expenses: Expense[]) => expenses.filter(isPaid).reduce((sum, e) => sum + e.amount, 0);

// Danh sách đã được daySummary lọc và sắp xếp theo ngày.
export function duplicateActivityIds(items: Activity[]) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const item of items) {
    if (!item.place_id) continue;
    if (seen.has(item.place_id)) duplicates.add(item.id);
    seen.add(item.place_id);
  }
  return duplicates;
}

export function daySummary(dayId: string, activities: Activity[]) {
  const items = activities.filter(a => a.day_id === dayId).sort((a, b) => a.order_index - b.order_index);
  return {
    items,
    cost: estimatedCost(items),
    durationMinutes: items.reduce((sum, a) => sum + (Number.isFinite(a.duration_minutes) ? a.duration_minutes : 0), 0),
  };
}

export function budgetKpi({ trip, expenses, members }: TravelState | Pick<TravelState, "expenses" | "members"> & { trip: Pick<TravelState["trip"], "total_budget"> }): BudgetKpi {
  const spent = totalSpent(expenses);
  const budget = trip.total_budget;
  const count = acceptedMembers(members).length;
  const percentUsed = budget ? spent * 100 / budget : spent ? 100 : 0;
  return {
    totalSpent: spent,
    remaining: budget - spent,
    percentUsed,
    averagePerPerson: count ? Math.round(spent / count) : 0,
    level: spent > budget ? "danger" : percentUsed >= 80 ? "warning" : "safe",
  };
}

export function categoryBreakdown(expenses: Expense[]): CategoryBreakdown[] {
  const total = totalSpent(expenses);
  return activityCategories.map(toExpenseCategory).map(category => {
    const amount = totalSpent(expenses.filter(e => e.category === category));
    return { category, amount, percent: total ? amount * 100 / total : 0 };
  });
}

export function checklistProgress(items: ChecklistItem[]) {
  return { checked: items.filter(i => i.is_checked).length, total: items.length };
}

// Mỗi ngày là một lộ trình độc lập. Các ngày đi cùng tuyến dùng chung kết quả OSRM.
export function routePlan(days: { items: Activity[] }[], places: Place[]) {
  const byId = new Map(places.map(p => [p.id, p]));
  const routes = new Map<string, { points: Point[]; count: number }>();
  const stops: (Activity & Point)[] = [];
  let missing = 0, skipped = 0;
  for (const { items } of days) {
    let points: Point[] = [];
    const finish = () => {
      if (points.length < 2) return;
      const key = JSON.stringify(points.map(p => [p.lng.toFixed(5), p.lat.toFixed(5)]));
      const route = routes.get(key);
      if (route) route.count++;
      else routes.set(key, { points, count: 1 });
    };
    for (const [i, item] of [...items].sort((a, b) => a.order_index - b.order_index).entries()) {
      const place = byId.get(item.place_id ?? "");
      if (i && (!points.length || !validPoint(place))) skipped++;
      if (!validPoint(place)) {
        missing++;
        finish();
        points = [];
        continue;
      }
      const point = { lng: place.lng, lat: place.lat };
      stops.push({ ...item, ...point });
      points.push(point);
    }
    finish();
  }
  return { stops, missing, skipped, routes: [...routes.values()] };
}

export function dailyRoutes(days: { items: Activity[] }[], places: Place[]) {
  return routePlan(days, places).routes;
}

export function sharePreview({ trip, days, activities, members }: TravelState) {
  return {
    trip,
    days: days.map(day => ({ ...day, ...daySummary(day.id, activities) })),
    destinations: totalDestinations(activities),
    estimatedCost: estimatedCost(activities),
    accepted: acceptedMembers(members).length,
    pending: members.filter(m => m.invite_status === "pending").length,
  };
}
