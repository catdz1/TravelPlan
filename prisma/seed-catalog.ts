import type { PrismaClient } from "../src/generated/prisma/client";
import { catalog, catalogReviews } from "./seed-data";
import { validateCatalog } from "./validate-catalog";

export async function seedCatalog(db: PrismaClient) {
  validateCatalog(catalog, catalogReviews);
  await db.$transaction([
    ...catalog.map(({ id, ...data }) =>
      db.place.upsert({ where: { id }, create: { id, ...data }, update: data })),
    ...catalogReviews.map(({ id, ...data }) =>
      db.review.upsert({ where: { id, isSample: true, userId: null }, create: { id, ...data }, update: data })),
  ]);
  return { places: catalog.length, reviews: catalogReviews.length };
}
