type Point = { lat: number; lng: number };
type Coordinate = [number, number];
const radians = (degrees: number) => degrees * Math.PI / 180;

export function haversineKm(a: Point, b: Point) {
  const h = Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function estimateRoute(points: Point[], speedKmh = 30) {
  const distanceKm = points.reduce((sum, p, i) => i ? sum + haversineKm(points[i-1], p) * 1.25 : sum, 0);
  return {
    distanceKm, durationMinutes: Math.round(distanceKm * 60 / speedKmh),
    coordinates: points.map((p): Coordinate => [p.lng, p.lat]),
    isEstimated: true, dashArray: [2, 2],
  };
}

export async function getRoute(points: Point[], signal?: AbortSignal, timeoutMs = 5000) {
  const fallback = estimateRoute(points);
  if (points.length < 2) return fallback;
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const url = "https://router.project-osrm.org/route/v1/driving/" +
      fallback.coordinates.join(";") + "?overview=full&geometries=geojson";
    const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (!response.ok) return fallback;
    const route = (await response.json()).routes?.[0];
    if (!Number.isFinite(route?.distance) || !Number.isFinite(route.duration) ||
        !Array.isArray(route.geometry?.coordinates) || route.geometry.coordinates.length < 2) return fallback;
    return {
      distanceKm: route.distance / 1000, durationMinutes: Math.round(route.duration / 60),
      coordinates: route.geometry.coordinates as Coordinate[], isEstimated: false, dashArray: undefined,
    };
  } catch {
    return fallback;
  }
}
