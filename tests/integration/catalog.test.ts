import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { expect, test } from "vitest";
import { catalog, catalogReviews, legacyPlaces } from "../../prisma/seed-data";
import { seedCatalog } from "../../prisma/seed-catalog";
import { centralRegion, regions } from "@/lib/place-info";
import { db, request, setup } from "./fixture";
import type { Place, TravelState } from "@/types/travel";

test("Nâng 8 → 9 → 10 giữ dữ liệu, khóa ngoại và seed lặp an toàn", async () => {
  // Chạy lịch sử migration thật trong schema riêng của travelplan_test đã được fixture kiểm tra.
  const namespace = "poi_" + randomUUID().replaceAll("-", "");
  const dir = mkdtempSync(join(tmpdir(), "tp-migrate-"));
  const migrations = join(dir, "migrations");
  const config = join(dir, "prisma.config.mjs");
  const url = new URL(process.env.DATABASE_URL!);
  url.searchParams.set("schema", namespace);
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }, { schema: namespace }) });
  const deploy = () => execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy", "--config", config],
    { env: { ...process.env, DATABASE_URL: url.href }, windowsHide: true, stdio: "inherit" });
  try {
    const ninth = "20270101090000_place_provenance";
    const tenth = "20270102090000_packing_requests";
    cpSync("prisma/migrations", migrations, { recursive: true, filter: path => !path.includes(ninth) && !path.includes(tenth) });
    writeFileSync(config, `export default { schema: ${JSON.stringify(resolve("prisma/schema.prisma"))},
      migrations: { path: ${JSON.stringify(migrations)} }, datasource: { url: process.env.DATABASE_URL } };`);
    deploy();
    await client.$transaction(async tx => {
      // Tên schema chỉ chứa tiền tố cố định và UUID nội bộ.
      await tx.$executeRawUnsafe("SET LOCAL search_path TO " + namespace);
      const count = await tx.$queryRaw<{ count: number }[]>`SELECT count(*)::int FROM _prisma_migrations WHERE finished_at IS NOT NULL`;
      expect(count[0].count).toBe(8);
      await tx.$executeRaw`INSERT INTO places SELECT * FROM json_populate_recordset(NULL::places, ${JSON.stringify(legacyPlaces)}::json)`;
      await tx.$executeRaw`INSERT INTO reviews SELECT * FROM json_populate_recordset(NULL::reviews,
        ${JSON.stringify(catalogReviews.map(r => ({ ...r, createdAt: r.date })))}::json)`;
    });
    const date = new Date("2027-01-02");
    await client.trip.create({ data: {
      title: "Chuyến cũ", slug: "cu", coverImageUrl: "", startDate: date, endDate: date, destination: "Hội An",
      departureCity: "Huế", totalBudget: 0, transportMode: "Xe", estimatedDistanceKm: 0,
      days: { create: { date, dayNumber: 1, title: "Ngày 1", activities: { create: {
        title: "Đi biển", orderIndex: 1, startTime: "08:00", durationMinutes: 30, category: "SIGHTSEEING", placeId: legacyPlaces[0].id,
      } } } },
    } });
    cpSync(join("prisma/migrations", ninth), join(migrations, ninth), { recursive: true });
    deploy();
    expect(await client.place.findMany()).toEqual(expect.arrayContaining(legacyPlaces));
    expect(await client.place.count()).toBe(10);
    expect(await client.review.findMany()).toEqual(expect.arrayContaining(catalogReviews.map(r => expect.objectContaining(r))));
    for (let i = 0; i < 2; i++) {
      await seedCatalog(client);
      expect(await client.place.count()).toBe(64);
      expect(await client.review.count()).toBe(5);
      expect(await client.activity.findMany({ include: { place: true } })).toMatchObject([{ place: { id: legacyPlaces[0].id } }]);
    }
    const { id, images, imageAttribution } = catalog.find(p => p.slug === "ho-hoan-kiem")!;
    const activity = await client.activity.findFirstOrThrow();
    await client.activity.update({ where: { id: activity.id }, data: { placeId: id } });
    await client.place.updateMany({ data: { images: [], imageAttribution: null } });
    await seedCatalog(client);
    expect(await client.place.count()).toBe(64);
    expect(await client.activity.findUniqueOrThrow({ where: { id: activity.id }, include: { place: true } }))
      .toMatchObject({ placeId: id, place: { id, images, imageAttribution } });

    const trip = await client.trip.findFirstOrThrow();
    const user = await client.user.create({ data: { name: "Chủ chuyến cũ" } });
    const member = await client.tripMember.create({ data: { userId: user.id, tripId: trip.id, role: "OWNER" } });
    await client.expense.create({ data: {
      tripId: trip.id, payerMemberId: member.id, createdByUserId: user.id, amount: 100000,
      date, category: "FOOD", description: "Ăn trưa",
    } });
    await client.note.create({ data: { tripId: trip.id, content: "Ghi chú cũ", version: 2 } });
    await client.checklistItem.create({ data: { tripId: trip.id, label: "Vật dụng cũ", isChecked: true, version: 3 } });
    const original = async () => ({
      places: await client.place.findMany({ orderBy: { id: "asc" } }),
      reviews: await client.review.findMany({ orderBy: { id: "asc" } }),
      activity: await client.activity.findMany(),
      expense: await client.expense.findMany(),
      notes: await client.note.findMany(),
      checklist: await client.checklistItem.findMany(),
    });
    const before = await original();
    const migrationCount = async () => (await client.$queryRawUnsafe<{ count: number }[]>(
      `SELECT count(*)::int FROM ${namespace}._prisma_migrations WHERE finished_at IS NOT NULL`))[0].count;
    expect(await migrationCount()).toBe(9);
    cpSync(join("prisma/migrations", tenth), join(migrations, tenth), { recursive: true });
    deploy();
    expect(await migrationCount()).toBe(10);
    expect(await client.packingRequest.count()).toBe(0);
    expect(await original()).toEqual(before);
  } finally {
    await client.$disconnect();
    rmSync(dir, { recursive: true, force: true });
    await db.$executeRawUnsafe("DROP SCHEMA IF EXISTS " + namespace + " CASCADE");
  }
}, 90000);

test("Lọc 10 khu vực, phân trang và chỉ chia sẻ trường công khai", async () => {
  const { owner, tripId, add } = await setup();
  const inserted = await db.place.createManyAndReturn({ data: catalog, skipDuplicates: true, select: { id: true } });
  const reviews = catalogReviews.filter(r => r.placeId === "place-pho-co-hoi-an").map(r => ({ ...r, id: randomUUID() }));
  try {
    await db.review.createMany({ data: reviews });
    const meta = await request<{ cities: string[] }>(owner, "placeMeta", "GET", {});
    const cities = regions(meta.cities);
    expect(cities).toHaveLength(10);
    for (const city of cities) {
      const ids: string[] = [];
      for (let page = 1; page <= 4; page++) {
        const query = new URLSearchParams({ city, pageInfo: "1", page: String(page), limit: "3", sort: "rating" });
        const result = await request<{ items: { id: string }[]; hasMore: boolean }>(owner, "places", "GET", {}, undefined, 200, query);
        ids.push(...result.items.map(p => p.id));
        if (!result.hasMore) break;
      }
      const expected = city === centralRegion ? legacyPlaces : catalog.filter(p => p.city === city);
      expect(ids.sort()).toEqual(expected.map(p => p.id).sort());
    }
    const placeId = "place-ho-hoan-kiem";
    const { images, imageAttribution, slug } = catalog.find(p => p.id === placeId)!;
    const photo = { id: placeId, images, imageAttribution };
    const query = new URLSearchParams({ ids: placeId });
    expect(await request(owner, "places", "GET", {}, undefined, 200, query)).toMatchObject([photo]);
    expect(await request(owner, "place", "GET", { slugOrId: slug })).toMatchObject({ place: photo });
    await add("Dạo hồ", { placeId, note: "Riêng tư" });
    const headers = { "X-Place-View": "summary" };
    const page = await request<{ items: Place[]; total: number }>(owner, "places", "GET", {}, undefined, 200,
      new URLSearchParams({ pageInfo: "1", q: "ho hoan kiem", price: "5" }), headers);
    expect(page.total).toBeGreaterThan(0);
    const card = page.items.find(p => p.id === placeId)!;
    expect(card).toMatchObject({ ...photo, ticket_price: null, dataStatus: "REFERENCE", sourceName: "Vietnam Tourism",
      sourceUrl: expect.stringContaining("vietnam.travel"), sourceUpdatedAt: null });
    expect(card).not.toHaveProperty("highlights");
    expect(card).not.toHaveProperty("description");
    const compact = await request<TravelState>(owner, "trip", "GET", { tripId }, undefined, 200, undefined, headers);
    expect(compact.places).toEqual([card]);
    expect(compact.activities[0].version).toBeGreaterThan(0);
    expect(compact.days[0].version).toBeGreaterThan(1);
    const full = await request<TravelState>(owner, "trip", "GET", { tripId });
    expect(full.places[0].description).toBeTruthy();
    expect({ ...compact, places: [] }).toEqual({ ...full, places: [] });
    const detail = await request<{ place: Place; reviews: { isSample: boolean }[] }>(owner, "place", "GET",
      { slugOrId: "pho-co-hoi-an" }, undefined, 200, undefined, headers);
    expect(detail.place.description).toBeTruthy();
    expect(detail.reviews).toHaveLength(3);
    expect(detail.reviews.every(r => r.isSample)).toBe(true);
    const { shareToken } = await request<{ shareToken: string }>(owner, "share", "PATCH", { tripId }, { access: "PUBLIC" });
    const result = await request<{ days: { activities: object[] }[] }>(owner, "publicShare", "GET", { shareToken });
    expect(result.days[0].activities).toEqual([{ title: "Dạo hồ", durationMinutes: 45, startTime: "09:00" }]);
    expect(JSON.stringify(result)).not.toMatch(/placeId|source|imageAttribution|dataStatus|Riêng tư/);
  } finally {
    await db.review.deleteMany({ where: { id: { in: reviews.map(r => r.id) } } });
    await db.place.deleteMany({ where: { id: { in: inserted.map(p => p.id) } } });
  }
});

test("Tìm không dấu, giá chưa biết, bộ lọc kết hợp và thứ tự phân trang", async () => {
  const { owner } = await setup();
  const inserted = await db.place.createManyAndReturn({ data: catalog, skipDuplicates: true, select: { id: true } });
  type Page = { items: { id: string; ticket_price: number | null }[]; total: number; hasMore: boolean };
  const get = (params: Record<string, string>, status = 200) => request<Page>(owner, "places", "GET", {},
    undefined, status, new URLSearchParams({ pageInfo: "1", limit: "50", ...params }));
  try {
    for (const [q, ascii] of [["Đà Nẵng", "da nang"], ["Đà Lạt", "Da Lat"], ["Hồ Chí Minh", "ho chi minh"],
      ["Hội An", "hoi an"], ["Hạ Long", "ha long"], ["Phú Quốc", "phu quoc"], ["Hồ Hoàn Kiếm", "ho hoan kiem"],
      ["Mì Quảng", "mi quang"], ["Hải sản", "hai san"]]) {
      const result = await get({ q });
      expect(result.total).toBeGreaterThan(0);
      expect(await get({ q: ascii })).toEqual(result);
    }
    expect((await get({ city: centralRegion })).total).toBe(10);
    const free = await get({ price: "1" });
    expect(free.items.map(p => p.ticket_price)).toEqual([0, 0]);
    expect((await get({ price: "5" })).total).toBe(54);
    expect((await get({ maxPrice: "99999" })).total).toBe(5);
    expect((await get({ city: centralRegion, category: "Thiên nhiên", q: "my khe", price: "1" }))
      .items.map(p => p.id)).toEqual(["place-my-khe"]);
    const ref = { sort: "distance", lat: String(catalog[0].lat), lng: String(catalog[0].lng) };
    expect((await get(ref)).items[0].id).toBe(catalog[0].id);
    const filters: Record<string, string>[] = [{ sort: "price" }, ref, { price: "5" }];
    for (const filter of filters) {
      const ids: string[] = [];
      const expected = catalog.filter(p => !("price" in filter) || p.ticketPrice === null);
      for (let i = 0; i < Math.ceil(expected.length / 7); i++) {
        const page = await get({ ...filter, page: String(i + 1), limit: "7" });
        expect(page.total).toBe(expected.length);
        expect(page.hasMore).toBe((i + 1) * 7 < expected.length);
        ids.push(...page.items.map(p => p.id));
      }
      expect(ids.sort()).toEqual(expected.map(p => p.id).sort());
    }
    const invalid: Record<string, string>[] = [{ minPrice: "-1" }, { price: "-1" }, { minPrice: "2", maxPrice: "1" },
      { limit: "51" }, { page: "0" }, { q: "a".repeat(151) }, { ...ref, lat: "NaN" },
      { ...ref, lng: "181" }, { ...ref, lat: "0", lng: "0" }, { sort: "distance" }];
    for (const params of invalid) await get(params, 400);
  } finally {
    await db.place.deleteMany({ where: { id: { in: inserted.map(p => p.id) } } });
  }
});
