import { expect, test } from "vitest";
import { SEED_DATA } from "../fixtures/trip";
import { validateCatalog } from "../../prisma/validate-catalog";
import { regions, reviewLabel, sourceLink, statusLabel, ticketLabel } from "@/lib/place-info";
import { catalog, catalogReviews, legacyPlaces } from "../../prisma/seed-data";

test("danh mục giữ ID gốc và đánh giá không tạo tài khoản", () => {
  expect(legacyPlaces.map(p => p.id)).toEqual(SEED_DATA.places.map(p => p.id));
  expect(new Set(catalog.map(p => p.slug)).size).toBe(64);
  expect(catalog.find(p => p.id === "place-pho-co-hoi-an")?.slug).toBe("pho-co-hoi-an");
  expect(catalogReviews).toHaveLength(5);
  expect(catalogReviews.map(r => r.id)).toEqual(SEED_DATA.reviews.map(r => r.id));
  expect(catalogReviews.every(r => r.userId === null && catalog.some(p => p.id === r.placeId))).toBe(true);
});

test("Danh mục Việt Nam có 10 khu vực, chỉ 5 đánh giá minh họa", () => {
  validateCatalog(catalog, catalogReviews);
  expect(regions([...new Set(catalog.map(p => p.city))])).toHaveLength(10);
  expect(catalogReviews.every(r => r.isSample)).toBe(true);
  expect(legacyPlaces.every(p => p.dataStatus === "DEMO")).toBe(true);
  const added = catalog.slice(10);
  for (const city of ["Hà Nội", "Hạ Long", "Sa Pa", "Ninh Bình", "Huế", "Nha Trang", "Đà Lạt", "TP. Hồ Chí Minh", "Phú Quốc"]) {
    expect(added.filter(p => p.city === city)).toHaveLength(6);
  }
  for (const p of added) {
    expect(p).toMatchObject({ rating: null, reviewCount: null, ticketPrice: null, openHours: null, images: [] });
    expect(["DEMO", "REFERENCE"]).toContain(p.dataStatus);
  }
});

test("Từ chối bản ghi lỗi trước khi nhập", () => {
  const [first, second] = catalog;
  for (const patch of [{ id: first.id }, { slug: first.slug }, { name: "" }, { lat: NaN }, { lng: 111 },
    { lat: 7 }, { lat: first.lat, lng: first.lng }, { sourceUrl: "javascript:alert(1)" }, { dataStatus: "OTHER" },
    { dataStatus: "REFERENCE", sourceUrl: "https://vietnam.travel" }, { dataStatus: "VERIFIED" },
    { rating: -1 }, { rating: 6 }, { ticketPrice: -1 }, { suggestedDurationMinutes: -1 }]) {
    expect(() => validateCatalog([first, { ...second, ...patch }], [])).toThrow();
  }
  expect(() => validateCatalog(catalog, [{ ...catalogReviews[0], isSample: false }])).toThrow();
});

test("Phân biệt thiếu giá và miễn phí, không tự tạo điểm đánh giá", () => {
  expect([statusLabel("DEMO"), statusLabel("REFERENCE"), statusLabel("VERIFIED")])
    .toEqual(["Dữ liệu mẫu", "Tham khảo", "Đã xác minh"]);
  expect(ticketLabel(null)).toBe("Chưa cập nhật giá");
  expect(ticketLabel(0)).toBe("Miễn phí");
  expect(reviewLabel(null, null)).toBe("Chưa có đánh giá");
  expect(reviewLabel(5, 0)).toBe("Chưa có đánh giá");
  expect(sourceLink("javascript:alert(1)")).toBeNull();
});
