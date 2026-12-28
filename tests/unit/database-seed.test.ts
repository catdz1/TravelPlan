import { expect, test } from "vitest";
import { SEED_DATA } from "@/data/seed";
import { catalog, catalogReviews, template, templateDays, templateActivities } from "../../prisma/seed-data";

test("danh mục giữ ID gốc và đánh giá không tạo tài khoản", () => {
  expect(catalog.map(p => p.id)).toEqual(SEED_DATA.places.map(p => p.id));
  expect(new Set(catalog.map(p => p.slug)).size).toBe(10);
  expect(catalog.find(p => p.id === "place-pho-co-hoi-an")?.slug).toBe("pho-co-hoi-an");
  expect(catalogReviews).toHaveLength(5);
  expect(catalogReviews.map(r => r.id)).toEqual(SEED_DATA.reviews.map(r => r.id));
  expect(catalogReviews.every(r => r.userId === null && catalog.some(p => p.id === r.placeId))).toBe(true);
});

test("chuyến mẫu riêng tư có đủ ngày và hoạt động liên kết hợp lệ", () => {
  expect(template).toMatchObject({
    id: "template-dn-ha-2027", slug: "da-nang-hoi-an-mau", isTemplate: true,
    shareAccess: "PRIVATE", shareToken: null,
    startDate: new Date("2027-01-09"), endDate: new Date("2027-01-12"),
  });
  expect(templateDays.every(d => d.tripId === template.id)).toBe(true);
  expect(templateDays.map(d => templateActivities.filter(a => a.dayId === d.id).length)).toEqual([3, 3, 4, 2]);
  expect(new Set(templateActivities.map(a => a.id)).size).toBe(12);
  expect(templateActivities.every(a => a.placeId === null || catalog.some(p => p.id === a.placeId))).toBe(true);
  expect(templateActivities.reduce((sum, a) => sum + a.cost, 0)).toBe(12500000);
});
