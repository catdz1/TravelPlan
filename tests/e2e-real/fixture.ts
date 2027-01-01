import { randomUUID } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";
import { getDb } from "../../src/server/db";
import { hashPassword, randomToken, tokenHash } from "../../src/server/auth/crypto";

const url = new URL(process.env.DATABASE_URL || "about:blank");
if (!process.env.E2E_REAL_RUN || url.hostname !== "127.0.0.1" || url.pathname !== "/travelplan_test" ||
    url.search || url.hash || !url.port || url.username !== "qa") throw Error("Cần PostgreSQL tạm của runner.");
export const db = getDb();
export const test = base.extend<{ newPage: () => Promise<Page> }>({
  newPage: async ({ browser, baseURL }, provide) => {
    const pages: Page[] = [];
    try {
      await provide(async () => {
        const context = await browser.newContext({ baseURL, locale: "vi-VN" });
        const page = await context.newPage();
        await mockMaps(page);
        pages.push(page);
        return page;
      });
    } finally {
      await Promise.all(pages.map(page => page.context().close()));
    }
  },
});
async function mockMaps(page: Page) {
  await page.route("https://router.project-osrm.org/**", r => r.fulfill({ status: 503 }));
  await page.route("https://tiles.openfreemap.org/**", r => r.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
}
test.beforeEach(async ({ page }) => { await mockMaps(page); });
test.beforeAll(async () => {
  const [row] = await db.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  expect(row.name).toBe("travelplan_test");
  expect(await db.place.count()).toBeGreaterThan(0);
});
test.afterAll(async () => { await db.$disconnect(); });

export const credentials = () => ({
  email: randomUUID() + "@example.test", name: "Khách " + randomUUID().slice(0, 8), password: randomToken() + "Aa1",
});

// next start không in link. Chỉ thay hash trên chính dòng chưa dùng mà đăng ký vừa tạo.
export async function verification(email: string) {
  const token = randomToken();
  const row = await db.verificationToken.findFirstOrThrow({
    where: { email, type: "EMAIL_VERIFY", usedAt: null, expiresAt: { gt: new Date() } },
  });
  await db.verificationToken.update({ where: { id: row.id }, data: { tokenHash: tokenHash(token) } });
  return { token, id: row.id };
}

export async function api(page: Page, path: string, data?: object, method = "POST", status = 200) {
  const response = await page.context().request.fetch("/api/" + path, {
    method, data, headers: { Origin: process.env.APP_URL! },
  });
  expect(response.status(), method + " " + path).toBe(status);
  return response.json();
}

// Tài khoản fixture dùng cùng hàm băm và phải đăng nhập qua HTTP để nhận cookie.
export async function login(page: Page) {
  const { email, password, name } = credentials();
  const user = await db.user.create({ data: { email, name, emailVerifiedAt: new Date(), passwordHash: await hashPassword(password) } });
  const session = await api(page, "auth/login", { email, password });
  expect(session.user.id).toBe(user.id);
  return { id: user.id, email, name };
}

export const tripData = () => ({
  title: "Huế " + randomUUID().slice(0, 8), destination: "Huế", requestId: randomUUID(),
  startDate: "2028-03-01", endDate: "2028-03-02",
});

export async function setup(page: Page) {
  const owner = await login(page);
  const { id }: { id: string } = await api(page, "trips", tripData());
  const path = "trips/" + id;
  const member = (userId: string) => db.tripMember.findUniqueOrThrow({ where: { tripId_userId: { tripId: id, userId } } });
  async function join(guest: Page, role: "EDITOR" | "VIEWER", viaUI = false) {
    const user = await login(guest);
    if (viaUI) {
      await page.goto("/" + path + "/share");
      await page.getByLabel("Email người nhận").fill(user.email);
      await page.getByLabel("Quyền lời mời").selectOption(role);
      const sent = page.waitForResponse(r => r.url().endsWith("/invitations") && r.request().method() === "POST");
      await page.getByRole("button", { name: "Gửi lời mời" }).click();
      expect((await sent).status()).toBe(200);
      await guest.goto("/invitations");
      await guest.getByRole("button", { name: "Chấp nhận", exact: true }).click();
      await guest.waitForURL("**/" + path + "/itinerary");
    } else {
      const invite = await api(page, path + "/invitations", { email: user.email, role });
      await api(guest, "invitations/" + invite.id + "/accept", {});
    }
    const row = await member(user.id);
    expect(row.role).toBe(role);
    return row.id;
  }
  return { owner, id, path, join, payer: (await member(owner.id)).id };
}
