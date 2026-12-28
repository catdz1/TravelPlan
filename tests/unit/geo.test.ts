import { expect, test, vi } from "vitest";
import { estimateRoute, getRoute, haversineKm } from "@/lib/geo";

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
