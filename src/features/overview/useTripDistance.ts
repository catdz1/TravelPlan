import { useQueries, queryOptions } from "@tanstack/react-query";
import { estimateRoute, getRoute, routeKey, type Point, type RouteMode } from "@/lib/geo";
import { routePlan } from "@/lib/selectors";
import { useUiStore } from "@/store/useUiStore";
import type { Activity, Place } from "@/types/travel";

function routeOptions(points: Point[], mode: RouteMode, index: number) {
  return queryOptions<Awaited<ReturnType<typeof getRoute>>>({
    queryKey: routeKey(points, mode),
    networkMode: "always",
    staleTime: query => query.state.data?.isEstimated && mode === "driving" ? 15_000 : 60_000,
    refetchOnReconnect: "always",
    queryFn: async ({ signal }) => {
      if (mode === "walking" || !navigator.onLine) return estimateRoute(points, mode);
      await new Promise<void>(resolve => {
        const timer = window.setTimeout(resolve, 300 + index * 1000);
        signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
      });
      signal.throwIfAborted();
      return getRoute(points, signal, 5000, mode);
    },
  });
}

export function useTripDistance(days: { items: Activity[] }[], places: Place[]) {
  const mode = useUiStore(s => s.routeMode);
  const { routes, ...plan } = routePlan(days, places);
  const results = useQueries({ queries: routes.map(({ points }, index) => routeOptions(points, mode, index)) });
  const lines = routes.map(({ points }, i) => results[i].data ?? estimateRoute(points, mode));
  const distanceKm = lines.reduce((sum, line, i) => sum + line.distanceKm * routes[i].count, 0);
  const durationMinutes = lines.reduce((sum, line, i) => sum + line.durationMinutes * routes[i].count, 0);
  const pending = mode === "driving" && results.some(r => r.isPending);
  const isEstimated = lines.some(line => line.isEstimated);
  const warning = plan.missing ? `Thiếu tọa độ tại ${plan.missing} điểm, bỏ qua ${plan.skipped} chặng.` : "";
  const description = mode === "walking" ? "Đi bộ · đường chim bay, 5 km/h" :
    pending ? "Đang cập nhật tuyến ô tô…" : isEstimated ? "Ô tô · chặng nét đứt ước tính ×1,25, 30 km/h" : "Ô tô · OSRM";
  return { ...plan, mode, lines, distanceKm, durationMinutes, isEstimated, pending, warning, description };
}
