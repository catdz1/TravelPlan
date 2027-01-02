import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, expect, vi } from "vitest";
import { issue } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { endpoint } from "@/server/services/route";
import { deleteTrip } from "@/server/services/trips";
import type { TravelState } from "@/types/travel";

// Chỉ thay ngữ cảnh request của Next. JWT, kiểm tra phiên, vai trò và truy vấn đều chạy thật.
const sessionContext = new AsyncLocalStorage<Record<string, string>>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (key: string) => ({ value: sessionContext.getStore()?.[key] }), set: () => {},
  }),
}));
vi.mock("next/server", async importOriginal => ({
  ...await importOriginal<typeof import("next/server")>(), connection: async () => {},
}));

const url = process.env.DATABASE_URL && new URL(process.env.DATABASE_URL);
if (!url || !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/travelplan_test" || url.search || url.hash) {
  throw new Error("Chỉ chạy integration với DATABASE_URL trỏ tới travelplan_test trên localhost, không kèm tham số.");
}

export const db = getDb();
const users: string[] = [];
const places: string[] = [];
beforeAll(async () => {
  const [row] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  expect(row.name).toBe("travelplan_test");
  vi.stubEnv("JWT_ACCESS_SECRET", randomUUID());
  vi.stubEnv("JWT_REFRESH_SECRET", randomUUID());
});

afterEach(async () => {
  if (!users.length && !places.length) return;
  await db.$transaction(async tx => {
    const trips = await tx.trip.findMany({ where: { members: { some: { role: "OWNER", userId: { in: users } } } } });
    for (const trip of trips) await deleteTrip(tx, trip);
    await tx.place.deleteMany({ where: { id: { in: places } } });
    await tx.user.deleteMany({ where: { id: { in: users } } });
  });
  users.length = places.length = 0;
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.$disconnect();
});

export async function account(name: string) {
  const email = randomUUID() + "@example.org";
  const { id } = await db.user.create({ data: { email, name, emailVerifiedAt: new Date() } });
  users.push(id);
  const session = await db.$transaction(tx => issue(tx, id, { ipAddress: "127.0.0.1", userAgent: "integration" }));
  return { id, email, token: session.access.token, refresh: session.refresh.token };
}
type Actor = Awaited<ReturnType<typeof account>>;

export function asActor<T>(actor: Actor, send: () => T) {
  return sessionContext.run({ tp_access_token: actor.token, tp_refresh_token: actor.refresh }, send);
}

export async function request<T = { id: string }>(
  actor: Actor, route: Parameters<typeof endpoint>[0], method: string, params: Record<string, string>,
  data?: object, status: number | number[] = 200, query?: URLSearchParams, headers?: HeadersInit,
): Promise<T> {
  const req = new Request("http://localhost/api/" + route + (query ? "?" + query : ""), { method, headers, body: JSON.stringify(data) });
  const response = await asActor(actor, () => endpoint(route)(req, { params: Promise.resolve(params) }));
  const result = await response.json();
  if (Array.isArray(status)) expect(status).toContain(response.status);
  else expect(response.status, method + " " + route + " " + (result.message ?? "")).toBe(status);
  return result;
}

export async function createTrip(owner: Actor) {
  const { id } = await request(owner, "trips", "POST", {}, {
    requestId: randomUUID(), title: "Hành trình Huế", destination: "Huế", startDate: "2027-01-01", endDate: "2027-01-03",
  });
  return id;
}

export async function setup() {
  const owner = await account("An");
  const tripId = await createTrip(owner);
  const days = await db.tripDay.findMany({ where: { tripId }, orderBy: { dayNumber: "asc" } });
  const payer = await db.tripMember.findUniqueOrThrow({ where: { tripId_userId: { tripId, userId: owner.id } } });
  const detail = () => request<TravelState>(owner, "trip", "GET", { tripId });
  async function join(name: string) {
    const actor = await account(name);
    const member = await db.tripMember.create({ data: { tripId, userId: actor.id, role: "EDITOR" } });
    return { actor, member };
  }
  const add = (title: string, fields: object = {}, actor = owner, status = 200) =>
    request(actor, "activities", "POST", { tripId }, {
      requestId: randomUUID(), dayId: days[0].id, title, startTime: "09:00", durationMinutes: 45, category: "SIGHTSEEING", ...fields,
    }, status);
  const expense = (amount: number, participantMemberIds: string[], status = "PAID") =>
    request(owner, "expenses", "POST", { tripId }, {
      payerMemberId: payer.id, participantMemberIds, amount, status,
      description: "Ăn trưa", category: "FOOD", date: "2027-01-01",
    });
  return { owner, tripId, days, payer, detail, join, add, expense };
}

export async function createPlace() {
  const { catalog } = await import("../../prisma/seed-data");
  const id = randomUUID();
  await db.place.create({ data: { ...catalog[0], id, slug: id } });
  places.push(id);
  return id;
}

export async function createCatalog(prefix: string) {
  const { catalog } = await import("../../prisma/seed-data");
  const rows = Array.from({ length: 80 }, (_, i) => {
    const id = randomUUID();
    return { ...catalog[0], id, slug: id, name: prefix + String(i).padStart(2, "0"),
      city: i === 79 ? "Huế" : "Đà Nẵng", category: i === 79 ? "FOOD" as const : "NATURE" as const };
  });
  await db.place.createMany({ data: rows });
  places.push(...rows.map(p => p.id));
  return rows.map(p => p.id);
}
