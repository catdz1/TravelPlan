import { routePlan } from "@/lib/selectors";
import { SEED_DATA } from "../fixtures/trip";
import { formatDistance, formatDuration } from "@/lib/format";
import { expect, test, vi } from "vitest";
import { estimateRoute, getRoute, haversineKm, validPoint, routeKey } from "@/lib/geo";

const points = [{ lat: 0, lng: 10 }, { lat: 0, lng: 11 }];
const coordinates = [[10, 0], [11, 0]];

test("một độ trên xích đạo và hệ số đường bộ 1,25", () => {
  const km = haversineKm(points[0], points[1]);
  expect(km).toBeCloseTo(111.194927, 5);
  const route = estimateRoute([...points, points[0]]);
  expect(route.distanceKm).toBeCloseTo(2 * km * 1.25, 8);
  expect(route.durationMinutes).toBe(556);
});

test.each([0, 1])("%i điểm không gọi OSRM", async count => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(await getRoute(points.slice(0, count))).toEqual({
    distanceKm: 0, durationMinutes: 0, isEstimated: true, dashArray: [2, 2], coordinates: coordinates.slice(0, count),
  });
  expect(fetch).not.toHaveBeenCalled();
});

test("OSRM nhận kinh độ trước vĩ độ, trả về đường thật theo km và phút", async () => {
  const path = [[10, 0], [10.3, 0.2], [11, 0]];
  const fetch = vi.fn().mockResolvedValue(Response.json({
    routes: [{ distance: 122500, duration: 7239, geometry: { coordinates: path } }],
  }));
  vi.stubGlobal("fetch", fetch);
  expect(await getRoute(points)).toEqual({
    distanceKm: 122.5, durationMinutes: 121, coordinates: path, isEstimated: false, dashArray: undefined,
  });
  expect(fetch).toHaveBeenCalledWith(
    "https://router.project-osrm.org/route/v1/driving/10,0;11,0?overview=full&geometries=geojson",
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
});

test.each([429, 503, 200])("HTTP %i không có tuyến trả về đường thẳng nét đứt", async status => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ routes: [] }, { status })));
  expect(await getRoute(points)).toEqual({ ...estimateRoute(points), coordinates, isEstimated: true, dashArray: [2, 2] });
});

test("hết thời gian chờ hủy yêu cầu và dùng tuyến ước lượng", async () => {
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
  const fetch = vi.fn((_url: string, { signal }: { signal: AbortSignal }) =>
    new Promise<Response>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))));
  vi.stubGlobal("fetch", fetch);
  const result = getRoute(points, undefined, 250);
  expect(timeout).toHaveBeenCalledWith(250);
  controller.abort(new DOMException("Hết thời gian chờ", "TimeoutError"));
  expect(await result).toEqual({ ...estimateRoute(points), coordinates, isEstimated: true, dashArray: [2, 2] });
});

test("Tách tuyến tại điểm thiếu, giữ đúng thứ tự ghim và số chặng bị bỏ qua", () => {
  const places = SEED_DATA.places.slice(0, 5);
  const items = places.map((p, i) => ({ ...SEED_DATA.activities[0], place_id: p.id, order_index: i + 1 }));
  const plan = routePlan([{ items: items.reverse() }], places.filter((_, i) => i !== 2));
  expect(plan.stops.map(s => s.order_index)).toEqual([1, 2, 4, 5]);
  expect(plan.routes.map(r => r.points.length)).toEqual([2, 2]);
  expect([plan.missing, plan.skipped]).toEqual([1, 2]);
});

test("Tọa độ lỗi không tạo yêu cầu hoặc đường nối giả", async () => {
  vi.stubGlobal("fetch", vi.fn());
  expect(validPoint(null)).toBe(false);
  for (const point of [{ lat: 0, lng: 0 }, { lat: NaN, lng: 4 }, { lat: 91, lng: 1 }, { lat: 1, lng: -181 }]) {
    expect(validPoint(point)).toBe(false);
    expect((await getRoute([points[0], point, points[1]])).coordinates).toEqual([]);
  }
  expect(fetch).not.toHaveBeenCalled();
});

test("Khóa tuyến tách thứ tự và phương tiện, đi bộ không gửi yêu cầu ô tô", async () => {
  vi.stubGlobal("fetch", vi.fn());
  const key = routeKey(points, "driving");
  expect(key).not.toEqual(routeKey([...points].reverse(), "driving"));
  expect(key).not.toEqual(routeKey(points, "walking"));
  expect(key).toEqual(routeKey(points.map(p => ({ ...p, lat: 1e-8 })), "driving"));
  const walk = await getRoute(points, undefined, 5000, "walking");
  expect(walk.isEstimated).toBe(true);
  expect(walk.distanceKm).toBeCloseTo(111.194927);
  expect(walk.durationMinutes).toBe(1334);
  expect(fetch).not.toHaveBeenCalled();
  expect(formatDistance(0.431)).toBe("431 m");
  expect(formatDistance(1.25)).toBe("1,3 km");
  expect(formatDuration(45)).toBe("45 phút");
  expect(formatDuration(65)).toBe("1 giờ 5 phút");
});

test("Hủy tuyến cũ không ghi fallback, lỗi mạng dùng ước lượng", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Offline")));
  const controller = new AbortController();
  controller.abort();
  await expect(getRoute(points, controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  expect(await getRoute(points)).toEqual(estimateRoute(points));
});
