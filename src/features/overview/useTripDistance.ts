import { useQueries } from "@tanstack/react-query";
import { estimateRoute, getRoute } from "@/lib/geo";
import { dailyRoutes, type sharePreview } from "@/lib/selectors";
import type { Place } from "@/types/travel";

export function useTripDistance(days: ReturnType<typeof sharePreview>["days"], places: Place[]) {
  const routes = dailyRoutes(days, places);
  const results = useQueries({
    queries: routes.map(({ points }, index) => ({
      // Dùng lại bộ nhớ đệm của RoutePanel, giãn các yêu cầu khi có nhiều ngày.
      queryKey: ["route", points],
      staleTime: 60000,
      networkMode: "always" as const,
      queryFn: async ({ signal }: { signal: AbortSignal }) => {
        if (!navigator.onLine) return estimateRoute(points);
        if (index) {
          await new Promise<void>(resolve => {
            const timer = window.setTimeout(resolve, index * 1000);
            signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
          });
          signal.throwIfAborted();
        }
        return getRoute(points, signal);
      },
    })),
  });
  if (!routes.length) return null;
  let distanceKm = 0;
  let isEstimated = false;
  routes.forEach(({ points, count }, i) => {
    const route = results[i].data ?? estimateRoute(points);
    distanceKm += route.distanceKm * count;
    isEstimated ||= route.isEstimated;
  });
  return { distanceKm, isEstimated };
}
