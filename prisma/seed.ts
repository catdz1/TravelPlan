import "./env";
import { getDb } from "../src/server/db";
import { catalog, catalogReviews, template, templateActivities, templateDays } from "./seed-data";

async function main() {
  const db = getDb();
  try {
    await db.$transaction([
      ...catalog.map(({ id, ...data }) =>
        db.place.upsert({ where: { id }, create: { id, ...data }, update: data })),
      ...catalogReviews.map(({ id, ...data }) =>
        db.review.upsert({ where: { id }, create: { id, ...data }, update: data })),
      db.trip.upsert({ where: { id: template.id }, create: template, update: template }),
      ...templateDays.map(({ id, ...data }) =>
        db.tripDay.upsert({ where: { id }, create: { id, ...data }, update: data })),
      ...templateActivities.map(({ id, ...data }) =>
        db.activity.upsert({ where: { id }, create: { id, ...data }, update: data })),
    ]);
    console.log(`Đã lưu ${catalog.length} địa điểm, ${catalogReviews.length} đánh giá và chuyến mẫu với ${templateDays.length} ngày, ${templateActivities.length} hoạt động.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
