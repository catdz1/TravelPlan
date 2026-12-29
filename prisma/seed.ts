import "./env";
import { getDb } from "../src/server/db";
import { catalog, catalogReviews } from "./seed-data";

async function main() {
  const db = getDb();
  try {
    await db.$transaction([
      ...catalog.map(({ id, ...data }) =>
        db.place.upsert({ where: { id }, create: { id, ...data }, update: data })),
      ...catalogReviews.map(({ id, ...data }) =>
        db.review.upsert({ where: { id }, create: { id, ...data }, update: data })),
    ]);
    console.log(`Đã lưu ${catalog.length} địa điểm và ${catalogReviews.length} đánh giá.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
