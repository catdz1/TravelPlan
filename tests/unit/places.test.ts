import { normalizeSearch } from "@/lib/text-search";
import { QueryClient } from "@tanstack/react-query";
import { expect, test, vi } from "vitest";
import { placePageOptions } from "@/hooks/usePlaces";

test("Chỉ tải trang đầu dù máy chủ báo vẫn còn địa điểm", async () => {
  const fetchPage = vi.fn(async () => Response.json({ items: [], hasMore: true }));
  vi.stubGlobal("fetch", fetchPage);
  const client = new QueryClient();
  const options = placePageOptions({ city: "Huế", category: "Ẩm thực" });
  const data = await client.fetchInfiniteQuery(options);
  expect(data.pageParams).toEqual([1]);
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(fetchPage).toHaveBeenCalledWith(expect.stringMatching(/limit=24.*page=1$/), expect.anything());
  client.clear();
});

test.each([
  ["Đà Nẵng", "da nang"], ["Đà Lạt", "da lat"], ["Hội An", "hoi an"], ["Hạ Long", "ha long"],
  ["Phú Quốc", "phu quoc"], ["Mì Quảng", "mi quang"], ["  ĐƯỜNG   đi  ", "duong di"],
])("Tìm %s không phân biệt dấu và dạng Unicode", (text, expected) => {
  expect(normalizeSearch(text)).toBe(expected);
  expect(normalizeSearch(text.toUpperCase().normalize("NFD"))).toBe(expected);
});
