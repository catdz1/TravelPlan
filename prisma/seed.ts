import "./env";
import { getDb } from "../src/server/db";
import { seedCatalog } from "./seed-catalog";

async function main() {
  const db = getDb();
  try {
    const { places, reviews } = await seedCatalog(db);
    console.log(`Đã lưu ${places} địa điểm và ${reviews} đánh giá.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
