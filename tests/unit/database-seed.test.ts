import { expect, test } from "vitest";
import { SEED_DATA } from "../fixtures/trip";
import { catalog, catalogReviews } from "../../prisma/seed-data";

test("danh mục giữ ID gốc và đánh giá không tạo tài khoản", () => {
  expect(catalog.map(p => p.id)).toEqual(SEED_DATA.places.map(p => p.id));
  expect(new Set(catalog.map(p => p.slug)).size).toBe(10);
  expect(catalog.find(p => p.id === "place-pho-co-hoi-an")?.slug).toBe("pho-co-hoi-an");
  expect(catalogReviews).toHaveLength(5);
  expect(catalogReviews.map(r => r.id)).toEqual(SEED_DATA.reviews.map(r => r.id));
  expect(catalogReviews.every(r => r.userId === null && catalog.some(p => p.id === r.placeId))).toBe(true);
});
