import { readFileSync } from "node:fs";
import { join } from "node:path";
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
  expect(added.filter(p => p.images.length === 0).map(p => p.slug)).toEqual(["vuon-quoc-gia-phu-quoc"]);
  for (const p of added) {
    expect(p).toMatchObject({ rating: null, reviewCount: null, ticketPrice: null, openHours: null });
    expect(p.images).toHaveLength(p.slug === "vuon-quoc-gia-phu-quoc" ? 0 : 1);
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

test("Ảnh địa điểm là tệp cục bộ hợp lệ, có nguồn cho ảnh mới", () => {
  for (const [index, place] of catalog.entries()) {
    for (const path of place.images) {
      expect(path).toMatch(/^\/images\/places\/[a-z0-9-]+\.(jpg|png|webp)$/);
      const data = readFileSync(join("public", path));
      expect(data.length).toBeGreaterThan(8192);
      if (path.endsWith(".jpg")) {
        expect(data.subarray(0, 3).toString("hex")).toBe("ffd8ff");
        expect(data.subarray(-2).toString("hex")).toBe("ffd9");
      } else if (path.endsWith(".png")) expect(data.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      else {
        expect(data.toString("ascii", 0, 4)).toBe("RIFF");
        expect(data.toString("ascii", 8, 12)).toBe("WEBP");
      }
      if (index >= legacyPlaces.length) {
        expect(path).toBe("/images/places/" + place.slug + ".jpg");
        expect(place.imageAttribution).toMatch(/^.+ \((CC0|Public domain|CC BY(-SA)? (2\.0|2\.5|3\.0|4\.0))\) — Wikimedia Commons$/);
      }
    }
  }
});

test("Chặn đường dẫn không hợp lệ và ảnh mới thiếu ghi công", () => {
  const place = catalog.find(p => p.slug === "ho-hoan-kiem")!;
  expect(place.images).toHaveLength(1);
  for (const path of ["/images/places/khong-ton-tai.jpg", "/images/../package.json", "https://example.org/file.jpg"]) {
    expect(() => validateCatalog([{ ...place, images: [path] }], [])).toThrow();
  }
  for (const imageAttribution of [null, "   "]) {
    expect(() => validateCatalog([{ ...place, imageAttribution }], [])).toThrow();
  }
  expect(() => validateCatalog([{ ...place, images: [], imageAttribution: null }], [])).not.toThrow();
});
