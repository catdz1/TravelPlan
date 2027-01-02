import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { decodeJwt, SignJWT } from "jose";
import { tokenHash } from "../../src/server/auth/crypto";
import { api, credentials, db, setup, test, tripData, verification } from "./fixture";

async function submit(page: Page, url: string, fields: Record<string, string>) {
  await page.goto(url);
  for (const [name, value] of Object.entries(fields)) await page.locator('input[name="' + name + '"]').fill(value);
  const response = page.waitForResponse(r => r.request().method() === "POST" &&
    r.url().endsWith(url === "/trips/new" ? "/api/trips" : "/api/auth" + url));
  await page.locator('form button[type="submit"]').click();
  const result = await response;
  expect(result.status()).toBe(200);
  return result.request().postDataJSON().requestId;
}

async function checkDataIntegrity(page: Page) {
  const { id } = await api(page, "trips", tripData());
  const path = "trips/" + id;
  const second = await page.context().newPage();

  await test.step("Hai hộp sửa chuyến gửi đúng trường đã đổi", async () => {
    for (const tab of [page, second]) {
      await tab.goto("/" + path + "/overview");
      await tab.getByRole("button", { name: "Chỉnh sửa", exact: true }).click();
      await tab.getByRole("dialog").waitFor();
    }
    for (const [tab, field, value, body] of [
      [page, "Ngân sách (đ)", "4500000", { totalBudget: 4500000 }],
      [second, "Tên chuyến đi", "Chuyến đi đổi tên", { title: "Chuyến đi đổi tên" }],
    ] as const) {
      const dialog = tab.getByRole("dialog");
      await dialog.getByLabel(field, { exact: true }).fill(value);
      const response = tab.waitForResponse(r => r.url().endsWith("/api/" + path) && r.request().method() === "PATCH");
      await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
      const saved = await response;
      expect(saved.status()).toBe(200);
      expect(saved.request().postDataJSON()).toEqual(body);
      await expect(dialog).toHaveCount(0);
    }
    expect(await db.trip.findUniqueOrThrow({ where: { id } }))
      .toMatchObject({ title: "Chuyến đi đổi tên", totalBudget: 4500000 });
  });

  await test.step("Hai tab tạo khoản chi độc lập giữ từng khoản và từng mã yêu cầu", async () => {
    const endpoint = "**/api/" + path + "/expenses";
    const posts: { requestId: string; previousRequestIds: string[] }[] = [];
    const patches: string[] = [];
    for (const tab of [page, second]) {
      tab.on("request", r => {
        if (r.url().endsWith("/api/" + path + "/expenses") && r.method() === "POST") posts.push(r.postDataJSON());
        if (r.url().includes("/api/" + path + "/expenses/") && r.method() === "PATCH") patches.push(r.url());
      });
    }
    for (const [tab, name, amount] of [[page, "Ăn trưa", "100000"], [second, "Taxi", "250000"]] as const) {
      await tab.goto("/" + path + "/budget");
      await tab.getByRole("button", { name: "Thêm khoản chi", exact: true }).click();
      const form = tab.getByRole("dialog");
      await form.getByPlaceholder("Nhập nội dung khoản chi").fill(name);
      await form.getByRole("spinbutton").fill(amount);
    }
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(endpoint, async route => {
      const result = await route.fetch();
      expect(result.status()).toBe(200);
      await gate;
      await route.fulfill({ response: result });
    }, { times: 1 });
    const save = (tab: typeof page) => tab.getByRole("dialog").getByRole("button", { name: "Lưu thay đổi", exact: true });
    try {
      await save(page).click();
      await expect.poll(() => db.expense.count({ where: { tripId: id } })).toBe(1);
      await save(second).click();
      await expect(second.getByRole("dialog").getByRole("alert")).toContainText("cửa sổ khác");
      await expect(second.getByPlaceholder("Nhập nội dung khoản chi")).toHaveValue("Taxi");
      expect(posts).toHaveLength(1);
    } finally {
      release();
    }
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await save(second).click();
    await expect(second.getByRole("dialog")).toHaveCount(0);
    expect(posts.map(p => p.previousRequestIds)).toEqual([[], []]);
    expect(new Set(posts.map(p => p.requestId)).size).toBe(2);
    expect(patches).toEqual([]);
    const rows = await db.expense.findMany({ where: { tripId: id }, orderBy: { amount: "asc" },
      select: { description: true, amount: true } });
    expect(rows).toEqual([{ description: "Ăn trưa", amount: 100000 }, { description: "Taxi", amount: 250000 }]);
  });

  await test.step("Tạo ghi chú và vật dụng bị mất phản hồi trả lại đúng bản ghi", async () => {
    await page.goto("/" + path + "/overview");
    for (const [kind, placeholder, field] of [
      ["notes", "Thêm ghi chú nhanh...", "content"], ["checklist", "Thêm đồ cần mang...", "label"],
    ] as const) {
      const count = () => kind === "notes" ? db.note.count({ where: { tripId: id } }) : db.checklistItem.count({ where: { tripId: id } });
      const target = "/api/" + path + "/" + kind;
      const bodies: object[] = [];
      let original: { id: string } | undefined;
      await page.route("**" + target, async route => {
        bodies.push(route.request().postDataJSON());
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        const row = await response.json();
        if (bodies.length === 1) {
          original = row;
          await route.abort("connectionreset");
        } else {
          expect(row).toEqual(original);
          await route.fulfill({ response });
        }
      });
      const input = page.getByPlaceholder(placeholder);
      await input.fill("Bản gốc ");
      await input.press("Enter");
      await expect(page.getByRole("button", { name: "Thử lại đúng yêu cầu cũ" })).toBeVisible();
      expect(await count()).toBe(1);
      await input.fill("Nội dung chưa gửi");
      await page.getByRole("button", { name: "Thử lại đúng yêu cầu cũ" }).click();
      await expect.poll(() => bodies.length).toBe(2);
      await expect(page.getByRole("button", { name: "Thử lại đúng yêu cầu cũ" })).toHaveCount(0);
      expect(bodies[1]).toEqual(bodies[0]);
      expect(bodies[0]).toMatchObject({ [field]: "Bản gốc", requestId: expect.any(String) });
      expect(await count()).toBe(1);
      await expect(input).toHaveValue("Nội dung chưa gửi");
      await input.clear();
    }
  });
}

test("1. Đăng ký, xác minh, đăng nhập và tạo chuyến qua giao diện", async ({ page }) => {
  const { email, name, password } = credentials();
  await submit(page, "/register", { name, email, password, confirmPassword: password });
  await page.waitForURL("**/workspace/**");
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  expect(user.emailVerifiedAt).toBeNull();
  const row = await verification(email);
  await page.goto("/verify-email?token=" + row.token);
  await expect(page.getByText("Email đã được xác minh thành công.")).toBeVisible();
  expect((await db.verificationToken.findUniqueOrThrow({ where: { id: row.id } })).usedAt).not.toBeNull();
  await api(page, "auth/logout", {});
  await submit(page, "/login", { email, password });
  await page.waitForURL("**/workspace/**");
  const { title, destination, startDate, endDate } = tripData();
  const requestId = await submit(page, "/trips/new", {
    title, destination, departureCity: "Hà Nội", transportMode: "Tàu", endDate, startDate,
  });
  await page.waitForURL("**/trips/*/itinerary");
  const tripId = new URL(page.url()).pathname.split("/")[2];
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.reload();
  await expect(page.locator("#planner")).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  expect(await db.trip.findUnique({ where: { id: tripId } })).toMatchObject({ title, destination });
  expect(await db.tripRequest.findMany({ where: { userId: user.id } })).toMatchObject([{ tripId, requestId }]);
  await checkDataIntegrity(page);
  await test.step("Đăng xuất ở tab thứ hai dọn dữ liệu ở tab đang mở chuyến", async () => {
    const tab = await page.context().newPage();
    await tab.goto("/trips/" + tripId + "/overview");
    await page.goto("/trips/" + tripId + "/overview");
    const heading = page.getByRole("heading", { name: title, exact: true, level: 1 });
    await expect(heading).toBeVisible();
    const firstRead = page.waitForResponse(r => r.url().endsWith("/api/auth/me"));
    await tab.getByRole("button", { name: "Menu tài khoản" }).click();
    await tab.getByRole("button", { name: "Đăng xuất" }).click();
    expect(await (await firstRead).json()).toMatchObject({ user: null });
    await expect(page).toHaveURL(/\/login\?next=/);
    await expect(heading).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Menu tài khoản" })).toHaveCount(0);
    expect(await db.trip.findUniqueOrThrow({ where: { id: tripId } })).toMatchObject({ title, destination });
  });
});

test("2. Lời mời thật và quyền OWNER, EDITOR, VIEWER", async ({ page, newPage }) => {
  const { path, id, join } = await setup(page);
  const editor = await newPage(), viewer = await newPage();
  await join(editor, "EDITOR", true);
  await join(viewer, "VIEWER", true);
  expect(await db.tripMember.count({ where: { tripId: id, role: "OWNER" } })).toBe(1);
  const note = await api(editor, path + "/notes", { content: "Ghi chú nhóm", requestId: randomUUID() });
  await api(editor, path + "/checklist", { label: "Áo khoác", requestId: randomUUID() });
  await api(editor, path + "/share", { access: "PUBLIC" }, "PATCH", 403);
  await api(editor, path, undefined, "DELETE", 403);
  const { days } = await api(editor, path, undefined, "GET");
  for (const [i, placeId] of ["place-my-khe", "place-cau-rong", undefined].entries()) {
    await api(editor, path + "/activities", {
      requestId: randomUUID(), dayId: days[0].id, title: "Điểm " + i, category: "SIGHTSEEING",
      startTime: "1" + i + ":00", durationMinutes: 30, placeId,
    });
  }
  await viewer.reload();
  await viewer.setViewportSize({ width: 1280, height: 720 });
  await expect(viewer.getByText("Ước lượng (Haversine)")).toBeVisible();
  await expect(viewer.getByText("Thiếu tọa độ tại 1 điểm, bỏ qua 1 chặng.")).toBeVisible();
  await viewer.getByLabel("Phương tiện lộ trình").selectOption("walking");
  await expect(viewer.getByText(/đường chim bay, 5 km/)).toBeVisible();
  await expect(viewer.locator("#planner")).toBeVisible();
  await expect(viewer.getByRole("button", { name: /Hoạt động tự tạo|Thêm vào lịch trình/ })).toHaveCount(0);
  expect(await viewer.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
  for (const width of [768, 390]) {
    await viewer.setViewportSize({ width, height: 844 });
    expect(await viewer.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await viewer.setViewportSize({ width: 1280, height: 720 });
  await viewer.goto("/" + path + "/explore");
  await expect(viewer.locator("h3").first()).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Thêm vào lịch trình" })).toHaveCount(0);
  await viewer.goto("/" + path + "/overview");
  await expect(viewer.getByText("Ghi chú nhóm")).toBeVisible();
  await expect(viewer.getByRole("checkbox", { name: "Áo khoác" })).toBeDisabled();
  await expect(viewer.locator("textarea, [data-packing-row]")).toHaveCount(0);
  await viewer.goto("/" + path + "/budget");
  await expect(viewer.getByRole("heading", { name: "Ngân sách chuyến đi" })).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Thêm khoản chi" })).toHaveCount(0);
  await api(viewer, path + "/notes", { content: "Sai", requestId: randomUUID() }, "POST", 403);
  await api(viewer, path + "/notes/" + note.id, { content: "Sai", expectedVersion: 1 }, "PATCH", 403);
  await api(viewer, path + "/notes/" + note.id, { expectedVersion: 1 }, "DELETE", 403);
  expect(await db.note.findMany({ where: { tripId: id } })).toMatchObject([{ content: "Ghi chú nhóm", version: 1 }]);
});

test("3. Hai phiên sửa cùng ghi chú và checklist", async ({ page, newPage }) => {
  const { path, join } = await setup(page);
  const editor = await newPage();
  await join(editor, "EDITOR");
  const note = await api(page, path + "/notes", { content: "Ban đầu", requestId: randomUUID() });
  const item = await api(page, path + "/checklist", { label: "Áo", requestId: randomUUID() });
  expect([note.version, item.version]).toEqual([1, 1]);
  const field = (p: Page) => p.getByLabel("Ghi chú 1", { exact: true });
  await Promise.all([page, editor].map(async p => {
    await p.goto("/" + path + "/overview");
    await expect(field(p)).toHaveValue("Ban đầu");
  }));
  const write = (p: Page) => p.waitForResponse(r => r.url().endsWith("/notes/" + note.id) && r.request().method() === "PATCH");
  const first = write(page);
  await field(page).fill("Bản A");
  expect((await first).status()).toBe(200);
  const stale = write(editor);
  await field(editor).fill("Nháp B");
  const conflict = await stale;
  expect(conflict.request().postDataJSON().expectedVersion).toBe(1);
  expect(conflict.status()).toBe(409);
  await expect(editor.getByText(/Đã bị thành viên khác chỉnh sửa/)).toBeVisible();
  await expect(field(editor)).toHaveValue("Nháp B");
  editor.once("dialog", d => d.accept());
  await editor.getByRole("button", { name: "Tải lại", exact: true }).click();
  await expect(field(editor)).toHaveValue("Bản A");
  expect(await db.note.findUnique({ where: { id: note.id } })).toMatchObject({ content: "Bản A", version: 2 });
  const checkbox = editor.getByRole("checkbox", { name: "Áo" });
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  const check = () => db.checklistItem.findUniqueOrThrow({ where: { id: item.id } });
  await expect.poll(check).toMatchObject({ version: 2, isChecked: true });
  await api(page, path + "/checklist/" + item.id, { expectedVersion: 1, isChecked: false }, "PATCH", 409);
  expect(await check()).toMatchObject({ version: 2, isChecked: true });
});

test("6. GET hết hạn, xoay phiên một lần và giữ nháp ghi chú", async ({ page, context }) => {
  const { path, owner } = await setup(page);
  const note = await api(page, path + "/notes", { content: "Ban đầu", requestId: randomUUID() });
  // Để ứng dụng hydrate trước khi tạm dừng bộ hẹn giờ tự lưu 450 ms.
  const now = Date.now();
  await page.clock.install({ time: now });
  await page.goto("/" + path + "/overview");
  const field = page.getByLabel("Ghi chú 1", { exact: true });
  await expect(field).toHaveValue("Ban đầu");
  await page.clock.pauseAt(Date.now() + 1000);
  await field.focus();
  await page.clock.fastForward(16000);
  await expect(field).toHaveValue("Ban đầu");
  await field.fill("Nháp chưa gửi");
  // Workspace tạm dừng polling khi nhập. Chuyển focus trong cùng hàng để không lưu khi blur.
  await page.getByRole("button", { name: "Xóa ghi chú 1" }).focus();
  const cookie = async (name: string) => (await context.cookies()).find(c => c.name === name)!;
  const access = await cookie("tp_access_token");
  const refresh = await cookie("tp_refresh_token");
  const expired = await new SignJWT(decodeJwt(access.value)).setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt(Math.floor(now / 1000) - 120).setExpirationTime(Math.floor(now / 1000) - 60)
    .sign(new TextEncoder().encode(process.env.JWT_ACCESS_SECRET!));
  await context.addCookies([{ ...access, value: expired }]);
  const events: string[] = [];
  page.on("response", r => {
    if (r.url().endsWith("/api/" + path) || r.url().endsWith("/api/auth/refresh"))
      events.push(r.request().method() + " " + r.status());
  });
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect.poll(() => events).toEqual(["GET 401", "POST 200", "GET 200"]);
  await expect(field).toHaveValue("Nháp chưa gửi");
  await expect(page).toHaveURL(new RegExp(path + "/overview$"));
  expect(await db.note.findUnique({ where: { id: note.id } })).toMatchObject({ content: "Ban đầu", version: 1 });
  const old = await db.refreshToken.findUniqueOrThrow({ where: { tokenHash: tokenHash(refresh.value) } });
  expect(old.revokedAt).not.toBeNull();
  const active = await db.refreshToken.findMany({ where: { userId: owner.id, revokedAt: null } });
  expect(active).toMatchObject([{ id: old.replacedByTokenId, familyId: old.familyId,
    tokenHash: tokenHash((await cookie("tp_refresh_token")).value) }]);
  expect((await cookie("tp_access_token")).value !== expired).toBe(true);
});

test("7. Khám phá 10 khu vực từ danh mục thật và xem nguồn", async ({ page }) => {
  const user = credentials();
  await api(page, "auth/register", { ...user, confirmPassword: user.password });
  const missing: string[] = [];
  page.on("response", r => {
    if (r.request().resourceType() === "image" && r.status() === 404) missing.push(r.url());
  });
  await page.goto("/workspace/explore");
  const select = page.getByLabel("Thành phố", { exact: true });
  await expect(select.locator("option")).toHaveCount(11);
  const cards = page.locator("section[aria-labelledby=results] h3:visible");
  await expect(cards).toHaveCount(24);
  for (const count of [48, 64]) {
    await page.getByRole("button", { name: "Xem thêm địa điểm" }).click();
    await expect(cards).toHaveCount(count);
  }
  expect(new Set(await cards.allTextContents()).size).toBe(64);
  const input = page.getByRole("searchbox");
  for (const [query, name] of [["da lat", "Ga Đà Lạt"], ["phu quoc", "Bãi Sao"], ["da nang", "Biển Mỹ Khê"]]) {
    await input.fill(query);
    await expect(cards.filter({ hasText: name })).toBeVisible();
  }
  await select.selectOption("Đà Nẵng – Hội An");
  await page.getByLabel("Danh mục", { exact: true }).selectOption("Thiên nhiên");
  await page.getByLabel("Mức giá").selectOption("1");
  await expect(cards).toHaveText(["Biển Mỹ Khê"]);
  await page.getByRole("button", { name: "Chọn Biển Mỹ Khê làm mốc" }).click();
  await expect(page.getByText(/ước lượng đường chim bay từ/)).toBeVisible();
  await page.getByLabel("Mức giá").selectOption("5");
  await expect(page.getByText("Không tìm thấy địa điểm phù hợp.")).toBeVisible();
  await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
  await expect(cards).toHaveCount(24);
  for (const [city, name] of [["Đà Lạt", "Ga Đà Lạt"], ["Phú Quốc", "Bãi Sao"], ["Hà Nội", "Hồ Hoàn Kiếm"]]) {
    await select.selectOption(city);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    const cards = page.locator("section[aria-labelledby=results]");
    await expect(cards.locator("h3")).toHaveCount(6);
    const places = await db.place.findMany({ where: { city } });
    await expect(cards.locator("img")).toHaveCount(places.filter(p => p.images.length).length);
    const image = cards.locator(`img[alt="${name}"]`);
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveJSProperty("naturalWidth", 800);
    await expect(image).toHaveJSProperty("complete", true);
    await expect(cards.getByText("Chưa cập nhật giá", { exact: true })).toHaveCount(6);
    await expect(cards.getByRole("img", { name, exact: true })).toBeVisible();
  }
  async function widths() {
    for (const [width, height] of [[1280,720], [1440,900], [768,900], [390,844]]) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
  await widths();
  await page.getByRole("heading", { name: "Hồ Hoàn Kiếm" }).getByRole("link").click();
  await page.waitForURL(url => url.pathname === "/places/ho-hoan-kiem");
  const details = page.locator("section:visible").filter({
    has: page.getByRole("heading", { name: "Hồ Hoàn Kiếm", exact: true, level: 1 }),
  });
  await expect(details).toBeVisible();
  const lake = await db.place.findFirstOrThrow({ where: { slug: "ho-hoan-kiem" } });
  await expect(page.getByRole("link", { name: lake.imageAttribution! })).toBeVisible();
  const gallery = page.locator('img[alt="Hồ Hoàn Kiếm"]:visible').first();
  await expect(gallery).toHaveJSProperty("naturalWidth", 800);
  await expect(gallery).toHaveJSProperty("complete", true);
  await expect(details.getByText("Tham khảo", { exact: true })).toBeVisible();
  await expect(details.getByRole("link", { name: "Vietnam Tourism" })).toHaveAttribute("href", /^https:\/\/vietnam\.travel\//);
  const reviews = page.locator("section:visible").filter({
    has: page.getByRole("heading", { name: "Đánh giá từ du khách", exact: true }),
  });
  await expect(reviews.getByText("Chưa có đánh giá", { exact: true })).toBeVisible();
  await widths();
  await page.goto("/places/pho-co-hoi-an");
  await expect(page.getByText("Dữ liệu mẫu", { exact: true })).toBeVisible();
  await expect(page.getByText("Đánh giá mẫu (minh họa)")).toHaveCount(3);
  await widths();
  expect(missing).toEqual([]);
});
