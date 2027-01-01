export type RouteMode = "driving" | "walking";
export type Point = { lat: number; lng: number };
export type Coordinate = [number, number];
const radians = (degrees: number) => degrees * Math.PI / 180;

export function validPoint(point: Point | null | undefined): point is Point {
  return !!point && Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
    Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 && !!(point.lat || point.lng);
}

export function routeKey(points: Point[], mode: RouteMode) {
  return ["route", mode, points.map(p => [Number(p.lng.toFixed(5)), Number(p.lat.toFixed(5))])] as const;
}

export function haversineKm(a: Point, b: Point) {
  const h = Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function estimateRoute(points: Point[], mode: RouteMode = "driving") {
  const walking = mode === "walking";
  const speedKmh = walking ? 5 : 30;
  if (!points.every(validPoint)) points = [];
  const distanceKm = points.reduce((sum, p, i) => i ? sum + haversineKm(points[i-1], p) * (walking ? 1 : 1.25) : sum, 0);
  return {
    distanceKm, durationMinutes: Math.round(distanceKm * 60 / speedKmh),
    coordinates: points.map((p): Coordinate => [p.lng, p.lat]),
    isEstimated: true, dashArray: [2, 2],
  };
}

export async function getRoute(points: Point[], signal?: AbortSignal, timeoutMs = 5000, mode: RouteMode = "driving") {
  signal?.throwIfAborted();
  const fallback = estimateRoute(points, mode);
  if (mode !== "driving" || fallback.coordinates.length < 2) return fallback;
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const url = "https://router.project-osrm.org/route/v1/driving/" +
      fallback.coordinates.join(";") + "?overview=full&geometries=geojson";
    const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (!response.ok) return fallback;
    const route = (await response.json()).routes?.[0];
    if (!Number.isFinite(route?.distance) || !Number.isFinite(route.duration) ||
        route.distance < 0 || route.duration < 0 || !Array.isArray(route.geometry?.coordinates) ||
        route.geometry.coordinates.length < 2 || !route.geometry.coordinates.every((c: unknown) =>
          Array.isArray(c) && c.length === 2 && validPoint({ lng: c[0], lat: c[1] }))) return fallback;
    return {
      distanceKm: route.distance / 1000, durationMinutes: Math.round(route.duration / 60),
      coordinates: route.geometry.coordinates as Coordinate[], isEstimated: false, dashArray: undefined,
    };
  } catch {
    signal?.throwIfAborted();
    return fallback;
  }
}
