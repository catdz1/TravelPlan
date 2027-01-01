import { statSync } from "node:fs";
import { join } from "node:path";
import { INITIAL_PLACES } from "./catalog-data";
import { z } from "zod";
import { sourceLink } from "../src/lib/place-info";

const text = z.string().trim().min(1);
const nonnegative = z.int().min(0);
const legacyIds = new Set(INITIAL_PLACES.map(p => p.id));
const localImage = z.string().regex(/^\/images\/places\/[a-z0-9-]+\.(jpg|webp|png)$/, { abort: true }).refine(path => {
  const file = statSync(join("public", path), { throwIfNoEntry: false });
  return file?.isFile() && file.size > 0;
}, { error: "Ảnh địa điểm không tồn tại hoặc rỗng." });

const place = z.object({
  id: text, slug: text.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), name: text, city: text, fullAddress: text,
  category: z.enum(["CULTURE", "NATURE", "SHOPPING", "FOOD", "ENTERTAINMENT"]),
  expenseCategory: z.enum(["FOOD", "ACCOMMODATION", "SIGHTSEEING", "SHOPPING", "TRANSPORT"]),
  description: text, shortDescription: text, suggestedDuration: text, suggestedDurationMinutes: nonnegative,
  lat: z.number().min(8).max(23.5), lng: z.number().min(102).max(110),
  rating: z.number().min(1).max(5).nullable(), reviewCount: nonnegative.nullable(),
  ticketPrice: nonnegative.nullable(), openHours: text.nullable(), images: z.array(localImage),
  imageAttribution: text.nullish(),
  dataStatus: z.enum(["DEMO", "REFERENCE", "VERIFIED"]), sourceName: text.nullish(),
  sourceUrl: text.refine(value => !!sourceLink(value)).nullish(),
}).refine(p => legacyIds.has(p.id) || !p.images.length || !!p.imageAttribution, "Thiếu nguồn ảnh địa điểm.")
  .refine(p => p.dataStatus === "DEMO" || !!p.sourceName, "Thiếu tên nguồn.")
  .refine(p => p.dataStatus !== "REFERENCE" || !!p.sourceUrl, "Thiếu liên kết tham khảo.");

const review = z.object({
  id: text, placeId: text, rating: z.int().min(1).max(5), isSample: z.boolean(), userId: text.nullable(),
}).refine(r => r.isSample || !!r.userId, "Đánh giá thật cần tài khoản.");

export function validateCatalog(input: unknown, comments: unknown) {
  const places = z.array(place).min(1).parse(input);
  const reviews = z.array(review).parse(comments);
  function unique(keys: string[], field: string) {
    if (new Set(keys).size !== keys.length) throw Error("Trùng " + field);
  }
  unique(places.map(p => p.id), "id");
  unique(places.map(p => p.slug), "slug");
  unique(places.map(p => [p.lat, p.lng].join(",")), "tọa độ");
  unique(reviews.map(r => r.id), "id đánh giá");
  const ids = new Set(places.map(p => p.id));
  if (reviews.some(r => !ids.has(r.placeId))) throw Error("Địa điểm không tồn tại.");
}
