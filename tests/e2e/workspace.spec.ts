import { test, expect, type Page } from "@playwright/test";
import { session } from "../fixtures/session";
import { tabTo } from "../fixtures/keyboard";
import { SEED_DATA } from "../fixtures/trip";
import { estimateRoute } from "../../src/lib/geo";
import { formatDistance } from "../../src/lib/format";
import { placePhotos } from "../../src/lib/place-photos";

const place = { ...SEED_DATA.places.find(p => p.id === "place-pho-co-hoi-an")!, slug: "pho-co-hoi-an" };
const user = { id: "u", name: "Hà", email: "me@example.org", emailVerifiedAt: "2026-01-01", avatarUrl: "" };
const trips = [{ id: "latest", title: "Chuyến cập nhật gần nhất " + "tên rất dài ".repeat(10) }, { id: "second", title: "Chuyến thứ hai" }];

async function setup(page: Page, many = false) {
  await session(page, many ? "multi" : "active");
  let saved = false;
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => { if (msg.type() === "error" || /hydration|did not match/i.test(msg.text())) errors.push(msg.text()); });
  await page.route("https://router.project-osrm.org/**", r => r.fulfill({ status: 503 }));
  await page.route("https://tiles.openfreemap.org/**", route => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.route("**/api/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(4);
    const ok = (json: unknown) => route.fulfill({ json });
    if (path === "/invitations" || /^\/trips\/[^/]+\/invitations$/.test(path)) return ok([]);
    if (path === "/auth/me") return ok({ user });
    if (path === "/trips" && request.method() === "POST") return ok({ id: "created" });
    if (path === "/trips") return ok({ trips: many ? trips : [], pendingInvitationsCount: 2 });
    if (path === "/places/meta") return ok({ cities: [place.city], categories: [place.category], total: 2 });
    if (path.endsWith("/suggestions")) return ok({ items: SEED_DATA.places, hasMore: false, cities: [place.city] });
    if (path === "/places") {
      const items = [place, { ...SEED_DATA.places[0], id: "another", name: "Điểm thứ hai", slug: "other" }];
      const params = new URL(request.url()).searchParams;
      if (params.has("saved")) return ok({ items: saved ? [place] : [], hasMore: false });
      const ids = params.get("ids");
      return ok(ids ? items.filter(p => ids.split(",").includes(p.id)) : { items, hasMore: false });
    }
    if (path === "/places/" + place.slug) return ok({ place, reviews: [], nearby_places: [] });
    if (path === "/favorites") return ok(saved ? [place] : []);
    if (path === "/favorites/" + place.id) return ok({ favorite: saved = !saved });
    if (path.startsWith("/trips/")) {
      const id = path.split("/")[2];
      return ok({ ...SEED_DATA, places: [], role: "OWNER", activities: [], expenses: [], trip: { ...SEED_DATA.trip, id, title: id } });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  return errors;
}

test("Ảnh Commons cục bộ trên thẻ và trang chi tiết", async ({ page }) => {
  const errors = await setup(page);
  const slug = "ho-hoan-kiem";
  const photo = placePhotos.get(slug)!;
  const lake = { ...place, id: "place-" + slug, slug, city: "Hà Nội", name: "Hồ Hoàn Kiếm",
    images: [photo.path], imageAttribution: photo.attribution };
  await page.route("**/api/places?*", r => r.fulfill({ json: { items: [lake], hasMore: false } }));
  await page.route("**/api/places/" + slug, r => r.fulfill({ json: { place: lake, reviews: [], nearby_places: [] } }));
  page.on("response", r => {
    if (r.request().resourceType() === "image" && r.status() === 404) errors.push(r.url());
  });
  await page.goto("/workspace/explore");
  const image = page.locator('img[alt="Hồ Hoàn Kiếm"]:visible').first();
  await expect(image).toHaveAttribute("loading", "lazy");
  await expect(image).toHaveAttribute("decoding", "async");
  await expect(image).toHaveJSProperty("naturalWidth", 800);
  await expect(image).toHaveJSProperty("complete", true);
  await page.getByRole("heading", { name: lake.name }).getByRole("link").click();
  await expect(page.getByRole("link", { name: photo.attribution })).toHaveAttribute("href", photo.source);
  await expect(image).toHaveAttribute("loading", "eager");
  await expect(image).toHaveAttribute("fetchpriority", "high");
  await expect(image).toHaveJSProperty("naturalWidth", 800);
  await expect(image).toHaveJSProperty("complete", true);
  expect(errors).toEqual([]);
});

test("Bàn phím tạo chuyến và đóng danh sách chuyến", async ({ page }) => {
  await setup(page, true);
  await page.goto("/trips/new?destination=Hue");
  const picker = page.getByLabel("Chọn chuyến đi", { exact: true });
  await tabTo(page, picker);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(page.locator("#trip-picker :focus")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toBeFocused();
  for (const [label, value] of [["Tên chuyến đi", "Da Nang"], ["Điểm xuất phát", "Hue"], ["Phương tiện", "Tau"]]) {
    await tabTo(page, page.getByLabel(label, { exact: true }));
    await page.keyboard.type(value);
  }
  await tabTo(page, page.getByRole("button", { name: "Tạo chuyến đi" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/trips/created/itinerary");
});

test("Bàn phím thêm hoạt động và đổi thứ tự theo phiên bản ngày", async ({ page }) => {
  await setup(page, true);
  const day = { ...SEED_DATA.days[0], version: 4 };
  const items = SEED_DATA.activities.slice(0, 1).map(a => ({ ...a, day_id: day.id, order_index: 1 }));
  const path = "**/api/trips/latest";
  await page.route(path, r => r.fulfill({ json: {
    ...SEED_DATA, days: [day], activities: items, role: "EDITOR", trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  await page.route(path + "/activities", r => {
    const body = r.request().postDataJSON();
    expect(body.requestId).toBeTruthy();
    items.push({ ...items[0], id: "custom", title: body.title, order_index: 2 });
    return r.fulfill({ json: { ...items[1], dayVersion: ++day.version } });
  });
  await page.route(path + "/activities/reorder", r => {
    const body = r.request().postDataJSON();
    expect(body).toMatchObject({ ids: ["custom", items[0].id], expectedDayVersion: 5 });
    for (const item of items) item.order_index = body.ids.indexOf(item.id) + 1;
    return r.fulfill({ json: { dayVersion: ++day.version } });
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/trips/latest/itinerary");
  const open = page.getByRole("button", { name: "Hoạt động tự tạo" });
  await tabTo(page, open);
  await page.keyboard.press("Space");
  const title = page.getByLabel("Tên hoạt động");
  await expect(title).toBeFocused();
  await page.keyboard.type("Di bo");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await tabTo(page, page.getByRole("button", { name: "Đưa lên Di bo" }));
  await page.keyboard.press("Enter");
  await expect(page.locator("#planner article").first()).toHaveId("activity-custom");
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
});

async function layout(page: Page) {
  const header = page.getByRole("banner");
  await expect(header.getByRole("navigation").getByRole("link")).toHaveText(["Lịch trình", "Khám phá", "Tổng quan", "Ngân sách", "Chia sẻ"]);
  await expect(header.getByLabel("Thông báo")).toHaveText("2");
  await expect(header.getByLabel("Menu tài khoản")).toBeVisible();
  await expect(header.getByRole("link", { name: "Tạo chuyến đi" })).toBeVisible();
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await header.evaluate(el => {
      const box = el.getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth && box.height <= 66 &&
        Array.from(el.querySelectorAll("button,a")).every(a => {
          const r = a.getBoundingClientRect();
          return !r.width || (r.left >= 0 && r.right <= innerWidth && r.top >= box.top && r.bottom <= box.bottom);
        });
    })).toBe(true);
  }
}

test("Năm tab trống, đã lưu, chi tiết và tạo chuyến từ địa điểm", async ({ page }) => {
  const errors = await setup(page);
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
  await expect(page.getByLabel("Chọn chuyến đi")).toHaveText("Chưa có chuyến đi");
  await layout(page);
  await nav.getByText("Tổng quan").click();
  await expect(page.getByText("0 thành viên", { exact: true })).toBeVisible();
  await nav.getByText("Ngân sách").click();
  await expect(page.getByText("0 đ", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Chưa có khoản chi nào.")).toBeVisible();
  await layout(page);
  await nav.getByText("Chia sẻ").click();
  await expect(page.getByRole("button", { name: /CSV/ })).toBeDisabled();
  await nav.getByText("Khám phá").click();
  await expect(page.getByRole("heading", { name: "Điểm thứ hai" })).toBeVisible();
  await layout(page);
  await page.getByRole("button", { name: "Lưu yêu thích " + place.name }).click();
  const remove = page.getByRole("button", { name: "Bỏ lưu " + place.name });
  await expect(remove).toBeVisible();
  await expect(remove).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Đã lưu" }).click();
  await expect(page.getByText("Điểm thứ hai")).toBeHidden();
  await expect(page.getByRole("link", { name: "Thêm vào chuyến đi" })).toHaveAttribute("href", "/trips/new?place=" + place.slug);
  await page.getByRole("heading", { name: place.name }).getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(place.name);
  await page.getByRole("link", { name: "Thêm vào chuyến đi" }).click();
  await expect(page.getByLabel("Điểm đến")).toHaveValue(place.city);
  await expect(page.getByRole("checkbox")).toBeChecked();
  await page.getByLabel("Tên chuyến đi").fill("Đi biển");
  await page.getByLabel("Điểm xuất phát").fill("Huế");
  await page.getByLabel("Phương tiện").fill("Tàu");
  const submit = page.waitForRequest(r => r.url().endsWith("/api/trips") && r.method() === "POST");
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  expect((await submit).postDataJSON().place).toBe(place.slug);
  await expect(page).toHaveURL("/trips/created/itinerary");
  expect(errors).toEqual([]);
});

test("Bỏ qua địa điểm không tồn tại", async ({ page }) => {
  await setup(page);
  await page.goto("/trips/new?place=unknown");
  await expect(page.getByLabel("Điểm đến")).toHaveValue("");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});

test("Chỉ lưu lượt mở khi đổi chuyến, không ghi lại khi đổi tab hoặc tải lại", async ({ page }) => {
  const errors = await setup(page, true);
  let lastTripId = "latest";
  const visits: string[] = [];
  await page.route("**/api/trips", route => route.fulfill({ json: { trips, lastTripId, pendingInvitationsCount: 0 } }));
  await page.route("**/api/trips/*/visit", route => {
    expect(route.request().method()).toBe("PUT");
    lastTripId = new URL(route.request().url()).pathname.split("/")[3];
    visits.push(lastTripId);
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/workspace/budget");
  await page.getByLabel("Chọn chuyến đi").click();
  await page.getByText("Chuyến thứ hai").click();
  await expect.poll(() => visits).toEqual(["second"]);
  await page.getByRole("navigation").getByText("Tổng quan").click();
  await expect(page).toHaveURL("/trips/second/overview");
  await page.reload();
  await expect(page.getByLabel("Chọn chuyến đi")).toHaveText("Chuyến thứ hai");
  await page.goto("/favorites");
  await expect(page.getByLabel("Chọn chuyến đi")).toHaveText("Chuyến thứ hai");
  expect(visits).toEqual(["second"]);
  expect(errors).toEqual([]);
});

test("Đi thẳng vào chuyến cập nhật gần nhất, giữ tab và đổi chuyến", async ({ page }) => {
  await setup(page, true);
  for (const path of ["/", "/dashboard", "/workspace", "/workspace/itinerary", "/login", "/register"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/trips/latest/itinerary");
  }
  await page.goto("/workspace/budget");
  await expect(page).toHaveURL("/trips/latest/budget");
  await layout(page);
  await page.getByLabel("Chọn chuyến đi").click();
  await page.getByText("Chuyến thứ hai").click();
  await expect(page).toHaveURL("/trips/second/budget");
  await page.getByLabel("Menu tài khoản").click();
  await page.getByRole("link", { name: "Đã lưu" }).click();
  await expect(page.getByRole("navigation").getByText("Khám phá")).toHaveAttribute("href", "/trips/second/explore");
  await page.goto("/login?next=%2Finvitations");
  await expect(page).toHaveURL("/invitations");
});

test("Welcome hiện ảnh cục bộ, lưu và bỏ lưu địa điểm", async ({ page }) => {
  const errors = await setup(page);
  await page.goto("/workspace/itinerary");
  await expect(page.getByText("Xin chào, Hà!")).toBeVisible();
  await expect(page.getByText("Xác minh email để bắt đầu tạo chuyến đi.")).toHaveCount(0);
  const inspiration = page.getByRole("region", { name: "Cảm hứng cho chuyến đi" });
  const save = inspiration.getByRole("button", { name: "Lưu " + place.name });
  await expect(inspiration.locator("img").first()).toHaveJSProperty("src", new URL(place.images[0], page.url()).href);
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "true");
  const shortcut = inspiration.getByRole("link", { name: "Địa điểm bạn đã lưu (1)" });
  await expect(shortcut).toHaveAttribute("href", "/favorites");
  await save.click();
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await expect(shortcut).toHaveCount(0);
  await inspiration.getByText("Xem tất cả").click();
  await expect(page).toHaveURL("/workspace/explore");
  expect(errors).toEqual([]);
});

test("Chưa xác minh email có thể gửi lại liên kết nhưng không thể tạo chuyến", async ({ page }) => {
  await setup(page);
  await page.route("**/api/auth/me", route => route.fulfill({
    json: { user: { ...user, name: "Minh Anh", emailVerifiedAt: null, avatarUrl: "/broken-avatar.jpg" } },
  }));
  await page.route("**/broken-avatar.jpg", route => route.fulfill({ contentType: "image/jpeg", body: "" }));
  let sent = false;
  await page.route("**/api/auth/resend-verification", async route => {
    expect(route.request().method()).toBe("POST");
    if (sent) return route.fulfill({ status: 429, json: {} });
    sent = true;
    await route.fulfill({ json: { message: "Đã gửi lại liên kết." } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/itinerary");
  await expect(page.getByLabel("Menu tài khoản")).toHaveText("MA");
  const notice = page.getByRole("complementary", { name: "Xác minh email" });
  await expect(notice).toContainText("Xác minh email để bắt đầu tạo chuyến đi.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await notice.getByRole("button").click();
  await expect(notice.getByRole("status")).toHaveText("Đã gửi lại liên kết.");
  await page.getByRole("link", { name: "Tạo chuyến đi đầu tiên" }).click();
  await expect(page).toHaveURL("/trips/new");
  await expect(page.locator("form > aside:first-child")).toBeVisible();
  await expect(page.getByRole("button", { name: "Tạo chuyến đi" })).toBeDisabled();
  await notice.getByRole("button").click();
  await expect(notice.getByRole("alert")).toHaveText("Quá nhiều yêu cầu. Vui lòng thử lại sau.");
});

for (const tab of ["itinerary", "explore", "overview", "budget", "share"]) {
  test("Menu chuyến đi giữ tab " + tab, async ({ page }) => {
    const errors = await setup(page, true);
    await page.goto("/trips/latest/" + tab);
    await page.getByLabel("Chọn chuyến đi").click();
    const link = page.getByRole("link", { name: "Chuyến thứ hai" });
    await expect(link).toHaveAttribute("href", "/trips/second/" + tab);
    await link.click();
    await expect(page).toHaveURL("/trips/second/" + tab);
    await expect(page.getByRole("navigation").locator('a[aria-current="page"]')).toHaveAttribute("href", "/trips/second/" + tab);
    await expect(page.getByLabel("Chọn chuyến đi")).toHaveText("Chuyến thứ hai");
    expect(errors).toEqual([]);
  });
}

test("Khám phá lọc theo giá và xóa bộ lọc trên điện thoại", async ({ page }) => {
  const errors = await setup(page);
  await page.route("**/api/places?*", route => {
    const params = new URL(route.request().url()).searchParams;
    const items = params.has("saved") ? [] : SEED_DATA.places.filter(p => !params.has("price") || !p.ticket_price);
    return route.fulfill({ json: { items, hasMore: false } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/workspace/explore");
  const featured = page.getByRole("region", { name: "Điểm đến nổi bật" });
  await expect(featured.getByRole("link")).toHaveCount(3);
  const cards = page.getByRole("heading", { level: 3 });
  await expect(cards).toHaveCount(SEED_DATA.places.length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByLabel("Mức giá").selectOption({ label: "Miễn phí" });
  await expect(featured).toHaveCount(0);
  await expect(cards).toHaveText(SEED_DATA.places.filter(p => p.ticket_price === 0).map(p => p.name));
  await page.getByRole("button", { name: "Đã lưu" }).click();
  await expect(page.getByText("Không tìm thấy địa điểm phù hợp.")).toBeVisible();
  await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
  await expect(featured).toBeVisible();
  await expect(cards).toHaveCount(SEED_DATA.places.length);
  expect(errors).toEqual([]);
});

test("Khám phá giữ chuyến hiện tại khi xem chi tiết và thêm vào giỏ", async ({ page }) => {
  const errors = await setup(page, true);
  await page.goto("/trips/latest/explore");
  const heading = page.getByRole("heading", { name: place.name });
  await expect(heading.getByRole("link")).toHaveAttribute("href", "/places/" + place.slug + "?tripId=latest");
  await page.getByRole("button", { name: "Thêm vào lịch trình", exact: true }).first().click();
  const cart = page.getByRole("complementary");
  await expect(cart.getByText(place.name)).toBeVisible();
  await cart.getByRole("button", { name: "Bỏ " + place.name }).click();
  await expect(cart.getByText("Chưa có địa điểm nào")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Lịch trình 1280×720 cuộn trong cột và cho phép trùng địa điểm trong ngày", async ({ page }) => {
  const errors = await setup(page, true);
  const catalogReads: string[] = [];
  page.on("request", r => { if (r.url().includes("/api/places")) catalogReads.push(r.url()); });
  const activities: typeof SEED_DATA.activities = [];
  const base = "**/api/trips/latest";
  await page.route("https://router.project-osrm.org/**", route => route.fulfill({ json: { routes: [] } }));
  await page.route(base, route => route.fulfill({ json: {
    ...SEED_DATA, places: activities.length ? [place] : [], role: "EDITOR", activities, trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  await page.route(base + "/activities", route => {
    const body = route.request().postDataJSON();
    expect(route.request().method()).toBe("POST");
    expect(body.placeId).toBe(place.id);
    const item = {
      version: 1, id: "added-" + activities.length, day_id: body.dayId, place_id: body.placeId, title: body.title,
      start_time: body.startTime, duration_minutes: body.durationMinutes, note: body.note,
      cost: body.cost, category: body.category.toLowerCase(),
      order_index: activities.filter(a => a.day_id === body.dayId).length + 1,
    };
    activities.push(item);
    return route.fulfill({ json: item });
  });
  await page.route(base + "/activities/added-0", route => {
    expect(route.request().method()).toBe("DELETE");
    expect(route.request().postDataJSON()).toEqual({ expectedVersion: 1 });
    activities.shift();
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/workspace/itinerary");
  const planner = page.locator("#planner");
  const suggestions = planner.locator("section").filter({ hasText: "Địa điểm gợi ý" });
  const handles = suggestions.getByRole("button", { name: /^Kéo / });
  await expect(handles).toHaveCount(SEED_DATA.places.length);
  const photos = suggestions.locator("img");
  await expect(photos.first()).toBeVisible();
  expect(await photos.count()).toBeLessThan(SEED_DATA.places.length);
  for (let i = 0; i < SEED_DATA.places.length; i++) {
    await handles.nth(i).scrollIntoViewIfNeeded();
    await expect.poll(() => photos.nth(i).evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
  await expect(suggestions.locator("img")).toHaveCount(SEED_DATA.places.length);
  await expect(planner.locator("section")).toHaveCount(3);
  const height = () => page.evaluate(() => document.documentElement.scrollHeight);
  expect(await height()).toBeLessThanOrEqual(722);
  expect(await height()).toBe(720);
  expect(catalogReads).toEqual([]);

  const add = suggestions.getByRole("button", { name: "Thêm " + place.name, exact: true });
  const cards = planner.getByRole("article");
  const warning = planner.getByText("Trùng trong ngày");
  await add.click();
  await expect(cards).toHaveCount(1);
  await expect(warning).toHaveCount(0);
  await add.click();
  await expect(cards).toHaveCount(2);
  await expect(cards.locator("img")).toHaveCount(2);
  await expect(warning).toBeVisible();
  expect(await height()).toBeLessThanOrEqual(722);
  expect(await planner.evaluate(el => Array.from(el.querySelectorAll("section > div"))
    .filter(column => getComputedStyle(column).overflowY === "auto").length)).toBe(2);
  expect(activities.map(a => a.day_id)).toEqual([SEED_DATA.days[0].id, SEED_DATA.days[0].id]);
  await page.reload();
  await expect(warning).toBeVisible();
  await planner.getByRole("button", { name: /^Ngày 2 / }).click();
  await expect(warning).toHaveCount(0);
  await add.click();
  await expect(cards).toHaveCount(1);
  await expect(warning).toHaveCount(0);
  await planner.getByRole("button", { name: /^Ngày 1 / }).click();
  await expect(warning).toBeVisible();
  await cards.first().getByRole("button", { name: "Xóa " + place.name }).click();
  await page.getByRole("button", { name: "Xác nhận xóa" }).click();
  await expect(cards).toHaveCount(1);
  await expect(warning).toHaveCount(0);
  expect(await height()).toBeLessThanOrEqual(722);
  expect(errors).toEqual([]);
});

test("Lịch trình chỉ xem có hai cột và không có hành động chỉnh sửa", async ({ page }) => {
  await setup(page, true);
  await page.route("https://router.project-osrm.org/**", route => route.fulfill({ json: { routes: [] } }));
  await page.route("**/api/trips/latest", route => route.fulfill({ json: {
    ...SEED_DATA, role: "VIEWER", trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  await page.goto("/workspace/itinerary");
  const planner = page.locator("#planner");
  await expect(planner.locator("section")).toHaveCount(2);
  await expect(planner.getByText("Ước lượng (Haversine)")).toBeVisible();
  await expect(planner.getByRole("article").first()).toBeVisible();
  await expect(planner.getByRole("button", { name: /^(Thêm |Xóa |Sửa |Sắp xếp |Kéo |Hoạt động tự tạo)/ })).toHaveCount(0);
  await expect(planner.getByRole("button", { name: /^Đưa (lên|xuống)/ })).toHaveCount(0);
  await expect(planner.getByRole("status").filter({ hasText: /Đã lưu|Đang lưu|Lưu thất bại/ })).toHaveCount(0);
  await expect(planner.locator("article input:not([readonly])")).toHaveCount(0);
});

test("Tổng quan dùng cùng quãng đường với Lịch trình và chỉ cộng chặng trong ngày", async ({ page }) => {
  const errors = await setup(page, true);
  const data = structuredClone(SEED_DATA);
  data.trip.id = "latest";
  data.trip.estimated_distance_km = 123;
  data.activities = data.activities.slice(0, 3);
  await page.route("**/api/trips/latest", route => route.fulfill({ json: { ...data, role: "OWNER" } }));
  const points = data.activities.flatMap(a => data.places.filter(p => p.id === a.place_id));
  const coordinates = estimateRoute(points).coordinates;
  let offline = false;
  await page.route("https://router.project-osrm.org/**", route => route.fulfill({
    json: { routes: offline ? [] : [{ distance: 27900, duration: 2100, geometry: { coordinates } }] },
  }));
  await page.goto("/workspace/itinerary");
  await expect(page.getByText("Đường bộ (OSRM)")).toBeVisible();
  await expect(page.getByText("27,9 km", { exact: true })).toBeVisible();
  await page.getByRole("navigation", { name: "Điều hướng chính" }).getByText("Tổng quan").click();
  await expect(page).toHaveURL("/trips/latest/overview");
  const card = page.locator("main section").filter({ has: page.getByText("Tổng quãng đường", { exact: true }) });
  await expect(card).toContainText("Đường bộ theo lịch trình");
  await expect(card).toContainText("27,9 km");
  data.activities.push(...data.activities.map(a => ({ ...a, id: "copy-" + a.id, day_id: data.days[1].id })));
  await page.reload();
  await expect(card).toContainText("55,8 km");
  offline = true;
  await page.reload();
  await expect(card).toContainText("Ước tính từ lịch trình");
  await expect(card).toContainText(formatDistance(2 * estimateRoute(points).distanceKm));
  data.activities = [];
  await page.reload();
  await expect(card).toContainText("Khoảng cách tự nhập");
  await expect(card).toContainText("123 km");
  expect(errors).toEqual([]);
});

test("Chèn nguyên tử, thử lại và cập nhật cảnh báo giờ", async ({ page }) => {
  await setup(page, true);
  const base = "**/api/trips/latest";
  const items = SEED_DATA.activities.slice(0, 2).map((a, index) => ({
    ...a, id: index ? "second" : "first", day_id: SEED_DATA.days[0].id, order_index: index + 1,
    start_time: index ? "22:30" : "23:00", duration_minutes: index ? 60 : 90,
  }));
  const requests: string[] = [];
  let release!: () => void;
  const response = new Promise<void>(resolve => { release = resolve; });
  await page.route("https://router.project-osrm.org/**", r => r.fulfill({ json: { routes: [] } }));
  await page.route(base, r => r.fulfill({ json: {
    ...SEED_DATA, role: "EDITOR", activities: items, trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  await page.route(base + "/activities/*", r => {
    expect(r.request().method()).toBe("PATCH");
    const item = items.find(a => r.request().url().endsWith("/" + a.id))!;
    expect(r.request().postDataJSON().expectedVersion).toBe(item.version);
    item.version++;
    item.start_time = r.request().postDataJSON().startTime;
    return r.fulfill({ json: item });
  });
  await page.route(base + "/activities", async r => {
    const body = r.request().postDataJSON();
    expect(body.beforeActivityId).toBe("second");
    expect(body.requestId).toBeTruthy();
    requests.push(body.requestId);
    if (requests.length === 1) {
      await response;
      return r.fulfill({ status: 409, json: { message: "Vị trí chèn đã thay đổi. Hãy tải lại lịch trình." } });
    }
    if (requests.length === 2) {
      items[1].order_index = 3;
      items.splice(1, 0, { ...items[0], id: "created", title: body.title, place_id: body.placeId,
        start_time: body.startTime, duration_minutes: body.durationMinutes, order_index: 2 });
      return r.abort("connectionreset");
    }
    return r.fulfill({ json: items[1] });
  });
  const planner = page.locator("#planner");
  const cards = planner.getByRole("article");
  const status = planner.getByRole("status").filter({ hasText: /Đã lưu|Đang lưu|Lưu thất bại/ });
  const capture = async (name: string) => {
    if (process.env.ITINERARY_SHOTS) await page.screenshot({
      path: "output/playwright/itinerary-batch2-" + name + ".png", fullPage: name === "390x844",
    });
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/workspace/itinerary");
  await expect(cards).toHaveCount(2);
  await expect(planner.getByText("Giờ đảo thứ tự")).toBeVisible();
  await expect(planner.getByText("Trùng lịch", { exact: true })).toHaveCount(2);
  await expect(planner.getByText("Vượt ngày")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await capture("1440x900");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await capture("390x844");
  await page.setViewportSize({ width: 1280, height: 720 });
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  expect(height).toBeLessThanOrEqual(720);
  if (process.env.ITINERARY_SHOTS) console.log("scrollHeight", height);
  await capture("1280x720");
  const drag = planner.getByRole("button", { name: "Kéo " + place.name });
  await drag.dragTo(cards.nth(1), { targetPosition: { x: 60, y: 30 }, steps: 12 });
  await expect(status).toHaveText("Đang lưu...");
  release();
  await expect(status).toHaveText("Lưu thất bại");
  await expect(cards).toHaveCount(2);
  expect(requests).toHaveLength(1);
  await capture("failed");
  const retry = planner.getByRole("button", { name: "Thử lại" });
  await retry.click();
  await expect(planner.getByText("Kiểm tra kết nối mạng.")).toBeVisible();
  await retry.click();
  await expect(status).toHaveText("Đã lưu");
  expect(requests).toEqual([requests[0], requests[0], requests[0]]);
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(1)).toHaveId("activity-created");
  for (const [i, time] of ["08:30", "10:00", "18:00"].entries()) {
    const field = cards.nth(i).getByLabel(/^Giờ bắt đầu/);
    await field.fill(time);
    await field.press("Enter");
    await expect.poll(() => items[i].start_time).toBe(time);
    await expect(status).toHaveText("Đã lưu");
  }
  await expect(planner.getByText(/Giờ đảo thứ tự|Trùng lịch|Vượt ngày/)).toHaveCount(0);
});

test("Hoạt động bị sửa ở phiên khác vẫn giữ bản nhập trong hộp thoại", async ({ page }) => {
  await setup(page, true);
  const item = { ...SEED_DATA.activities[0], version: 5 };
  const path = "**/api/trips/latest";
  await page.route(path, r => r.fulfill({ json: {
    ...SEED_DATA, activities: [item], role: "EDITOR", trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  let attempts = 0;
  await page.route(path + "/activities/" + item.id, r => {
    attempts++;
    expect(r.request().postDataJSON()).toMatchObject({ title: "Bản đang nhập", expectedVersion: 5 });
    item.version++;
    item.title = "Tên mới từ nhóm";
    return r.fulfill({ status: 409, json: { message: "Dữ liệu đã được thành viên khác cập nhật." } });
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/workspace/itinerary");
  await page.getByRole("button", { name: "Sửa " + item.title }).click();
  const dialog = page.getByRole("dialog");
  const field = dialog.getByLabel("Tên hoạt động");
  await field.fill("Bản đang nhập");
  await dialog.getByText("Lưu thay đổi").click();
  await expect(dialog.getByRole("alert")).toContainText("thành viên khác");
  await expect(field).toHaveValue("Bản đang nhập");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await dialog.getByRole("button", { name: "Tải lại" }).click();
  await expect(page.getByRole("article").getByText("Tên mới từ nhóm")).toBeVisible();
  expect(attempts).toBe(1);
});

test("Tick checklist chỉ tải lại chi tiết chuyến đang mở", async ({ page }) => {
  await setup(page, true);
  const item = { ...SEED_DATA.checklist[0], is_checked: false };
  const reads: string[] = [];
  const path = "**/api/trips/latest";
  await page.route(path, r => r.fulfill({ json: {
    ...SEED_DATA, role: "OWNER", activities: [], checklist: [item], trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  await page.route(path + "/checklist/" + item.id, r => {
    expect(r.request().postDataJSON()).toEqual({ expectedVersion: 1, isChecked: true });
    item.is_checked = r.request().postDataJSON().isChecked;
    item.version++;
    return r.fulfill({ json: { id: item.id, label: item.label, isChecked: item.is_checked, version: item.version } });
  });
  await page.goto("/workspace/overview");
  const checkbox = page.getByRole("checkbox", { name: item.label });
  await expect(checkbox).not.toBeChecked();
  page.on("request", r => {
    const url = new URL(r.url());
    if (r.method() === "GET" && /^\/api\/(trips|places)(\/|$)/.test(url.pathname)) reads.push(url.pathname);
  });
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  expect(reads).toEqual(["/api/trips/latest"]);
});

test("Sửa nhanh hai ô dùng phiên bản vừa lưu trong cùng hàng đợi", async ({ page }) => {
  await setup(page, true);
  const item = { ...SEED_DATA.activities[0], version: 1 };
  const path = "**/api/trips/latest";
  await page.route(path, r => r.fulfill({ json: {
    ...SEED_DATA, activities: [item], role: "EDITOR", trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  const versions: number[] = [];
  let release!: () => void;
  const first = new Promise<void>(resolve => { release = resolve; });
  await page.route(path + "/activities/" + item.id, async r => {
    const body = r.request().postDataJSON();
    versions.push(body.expectedVersion);
    if (versions.length === 1) await first;
    expect(body.expectedVersion).toBe(item.version);
    item.version++;
    item.note = body.note ?? item.note;
    item.duration_minutes = body.durationMinutes ?? item.duration_minutes;
    await r.fulfill({ json: item });
  });
  await page.goto("/workspace/itinerary");
  const card = page.locator("#planner article");
  const duration = card.getByLabel(/^Thời lượng/);
  await duration.fill("73");
  await duration.press("Enter");
  const note = card.getByLabel(/^Ghi chú/);
  await note.fill("Mang nước");
  await note.press("Enter");
  release();
  await expect.poll(() => versions).toEqual([1, 2]);
  await expect.poll(() => item.note).toBe("Mang nước");
  expect(item.duration_minutes).toBe(73);
});

test("Thử lại PATCH mất phản hồi nhận ra bản đã lưu, không gửi đúp", async ({ page }) => {
  await setup(page, true);
  const item = { ...SEED_DATA.activities[0], version: 1 };
  const path = "**/api/trips/latest";
  await page.route(path, r => r.fulfill({ json: {
    ...SEED_DATA, activities: [item], role: "EDITOR", trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  const versions: number[] = [];
  await page.route(path + "/activities/" + item.id, r => {
    const body = r.request().postDataJSON();
    versions.push(body.expectedVersion);
    item.version++;
    item.note = body.note;
    return versions.length === 1 ? r.abort("connectionreset") : r.fulfill({ json: item });
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/workspace/itinerary");
  const planner = page.locator("#planner");
  const note = planner.getByLabel(/^Ghi chú/);
  await note.fill("Mang ô");
  await note.press("Enter");
  await expect(planner.getByText("Lưu thất bại")).toBeVisible();
  await planner.getByRole("button", { name: "Thử lại" }).click();
  await expect(planner.getByText("Đã lưu", { exact: true })).toBeVisible();
  await expect(note).toHaveValue("Mang ô");
  expect(versions).toEqual([1]);
  await note.fill("Mang áo");
  await note.press("Enter");
  await expect.poll(() => versions).toEqual([1, 2]);
  await expect(planner.getByText("Đã lưu", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
});

test("Khôi phục thứ tự đã lưu sau lỗi 502 và chặn lần kéo xung đột", async ({ page }) => {
  await setup(page, true);
  const day = { ...SEED_DATA.days[0], version: 1 };
  const items = SEED_DATA.activities.slice(0, 2).map(a => ({ ...a }));
  const path = "**/api/trips/latest";
  await page.route(path, r => r.fulfill({ json: {
    ...SEED_DATA, days: [day], activities: items, role: "EDITOR", trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  const versions: number[] = [];
  await page.route(path + "/activities/reorder", r => {
    const body = r.request().postDataJSON();
    versions.push(body.expectedDayVersion);
    if (versions.length === 1) {
      day.version++;
      for (const a of items) a.order_index = body.ids.indexOf(a.id) + 1;
      return r.fulfill({ status: 502, json: { message: "Mất phản hồi" } });
    }
    return r.fulfill({ status: 409, json: { message: "Danh sách hoạt động đã thay đổi." } });
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/workspace/itinerary");
  const planner = page.locator("#planner");
  const cards = planner.getByRole("article");
  const drag = () => cards.first().getByRole("button", { name: /^Sắp xếp/ }).dragTo(cards.nth(1), { steps: 15 });
  await drag();
  await expect(planner.getByText("Mất phản hồi")).toBeVisible();
  await planner.getByRole("button", { name: "Thử lại" }).click();
  await expect(planner.getByText("Đã lưu", { exact: true })).toBeVisible();
  await expect(cards.first()).toHaveId("activity-" + items[1].id);
  await drag();
  await expect(planner.getByText("Lưu thất bại")).toBeVisible();
  await expect(planner.getByRole("button", { name: "Tải lại" })).toBeVisible();
  expect(versions).toEqual([1, 2]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("Đồng bộ ngày đang mở, dừng khi có xung đột lịch trình", async ({ page }) => {
  await page.clock.install();
  await setup(page, true);
  await page.route("**/api/trips", r => r.fulfill({ json: { trips, lastTripId: "latest" } }));
  const path = "**/api/trips/latest";
  const item = { ...SEED_DATA.activities[0] };
  let reads = 0;
  await page.route(path, r => {
    reads++;
    return r.fulfill({ json: { ...SEED_DATA, activities: [item], role: "EDITOR", trip: { ...SEED_DATA.trip, id: "latest" } } });
  });
  await page.route(path + "/activities/" + item.id, r => r.fulfill({ status: 409, json: { message: "Phiên bản cũ" } }));
  await page.goto("/workspace/itinerary");
  const card = page.locator("#planner article");
  await expect(card).toContainText(item.title);
  item.title = "Tên do đồng đội sửa";
  item.version++;
  await page.clock.fastForward(16000);
  await expect(card).toContainText(item.title);
  const note = card.getByLabel(/^Ghi chú/);
  await note.fill("Đang viết");
  await page.clock.fastForward(16000);
  await expect(note).toHaveValue("Đang viết");
  await note.press("Enter");
  await expect(page.getByText("Lưu thất bại", { exact: true })).toBeVisible();
  await page.clock.fastForward(31000);
  await expect(page.getByText("Phiên bản cũ", { exact: true }).first()).toBeVisible();
  expect(reads).toBe(2);
});

for (const status of [403, 404]) test("Ngừng đồng bộ sau HTTP " + status, async ({ page }) => {
  await page.clock.install();
  await setup(page, true);
  await page.route("**/api/trips", r => r.fulfill({ json: { trips, lastTripId: "latest" } }));
  let reads = 0;
  let refreshes = 0;
  await page.route("**/api/auth/refresh", r => { refreshes++; return r.fulfill({ json: { ok: true } }); });
  await page.route("**/api/trips/latest", r => ++reads === 1
    ? r.fulfill({ json: { ...SEED_DATA, role: "VIEWER", trip: { ...SEED_DATA.trip, id: "latest" } } })
    : r.fulfill({ status, json: { message: "Không còn quyền truy cập" } }));
  await page.goto("/workspace/budget");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ngân sách chuyến đi");
  await page.clock.fastForward(16000);
  await expect(page.getByRole("alert").filter({ hasText: "Không còn quyền truy cập" })).toHaveText("Không còn quyền truy cập");
  await page.clock.fastForward(45000);
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  expect(reads).toBe(2);
  expect(refreshes).toBe(0);
  await expect(page.getByRole("heading", { name: "Ngân sách chuyến đi" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: status === 403 ? /không còn quyền/ : /Không tìm thấy/ })).toBeVisible();
  await page.getByRole("button", { name: "Về danh sách chuyến đi" }).click();
  await expect(page.locator("#trip-picker")).toBeVisible();
  await expect(page.locator("#trip-picker a[href*='/latest/']")).toHaveCount(0);
});

test("Giỏ lấy địa điểm ở hai trang danh mục và thêm cùng lúc khi chuyến chưa có địa điểm", async ({ page }) => {
  await setup(page, true);
  const pages: string[] = [];
  const list = Array.from({ length: 51 }, (_, i) => ({
    ...place, id: "place-" + i, slug: "place-" + i, name: "Điểm " + i,
  }));
  await page.route("**/api/places?*", r => {
    const params = new URL(r.request().url()).searchParams;
    const number = Number(params.get("page"));
    const limit = Number(params.get("limit"));
    if (params.has("ids")) return r.fulfill({ json: list.filter(p => params.get("ids")!.split(",").includes(p.id)) });
    pages.push(String(number));
    return r.fulfill({ json: { items: list.slice((number - 1) * limit, number * limit), hasMore: number * limit < list.length } });
  });
  let submitted: string[] = [];
  await page.route("**/api/trips/latest/activities/batch", r => {
    submitted = r.request().postDataJSON().placeIds;
    return r.fulfill({ json: { count: 2, dayVersion: 2 } });
  });
  await page.goto("/trips/latest/explore");
  const add = page.getByRole("button", { name: "Thêm vào lịch trình", exact: true });
  await expect(add).toHaveCount(24);
  const more = page.getByRole("button", { name: "Xem thêm địa điểm" });
  await more.click();
  await expect(add).toHaveCount(48);
  expect(pages).toEqual(["1", "2"]);
  await more.click();
  await expect(add).toHaveCount(51);
  await expect(more).toHaveCount(0);
  await add.first().click();
  await add.last().click();
  const cart = page.getByRole("complementary");
  await expect(cart.getByText("Điểm 0", { exact: true })).toBeVisible();
  await expect(cart.getByText("Điểm 50", { exact: true })).toBeVisible();
  await cart.getByRole("button", { name: "Thêm vào lịch trình ngày" }).click();
  await expect(cart.getByText("Chưa có địa điểm nào")).toBeVisible();
  expect(submitted).toEqual(["place-0", "place-50"]);
  expect(pages).toEqual(["1", "2", "3"]);
});

test("Danh mục 100 địa điểm tải từng trang theo yêu cầu", async ({ page }) => {
  await setup(page, true);
  const list = Array.from({ length: 100 }, (_, i) => ({
    ...place, id: "p" + i, slug: "p" + i, name: "Điểm " + i, city: i === 99 ? "Huế" : "Đà Nẵng",
  }));
  const requests: string[] = [];
  let meta = 0;
  await page.route("**/api/places/meta", r => {
    meta++;
    return r.fulfill({ json: { cities: ["Đà Nẵng", "Huế"], categories: [place.category], total: 100 } });
  });
  await page.route("**/api/places?*", r => {
    const params = new URL(r.request().url()).searchParams;
    if (params.has("ids")) {
      requests.push("ids=" + params.get("ids"));
      return r.fulfill({ json: list.filter(p => params.get("ids")!.split(",").includes(p.id)) });
    }
    const number = Number(params.get("page"));
    const limit = Number(params.get("limit"));
    const city = params.get("city"), q = params.get("q");
    requests.push([number + "/" + limit, city, q].filter(Boolean).join("-"));
    const results = list.filter(p => (!city || p.city === city) && (!q || p.name.includes(q)));
    return r.fulfill({ json: { items: results.slice((number - 1) * limit, number * limit), hasMore: number * limit < results.length } });
  });
  await page.goto("/trips/latest/explore");
  const add = page.getByRole("button", { name: "Thêm vào lịch trình", exact: true });
  await expect(add).toHaveCount(24);
  expect(requests).toEqual(["1/24"]);
  expect(meta).toBe(1);
  await page.getByRole("button", { name: "Xem thêm địa điểm" }).click();
  await expect(add).toHaveCount(48);
  expect(requests).toEqual(["1/24", "2/24"]);
  await page.getByLabel("Thành phố", { exact: true }).selectOption("Huế");
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Điểm 99"]);
  await page.getByLabel("Thành phố", { exact: true }).selectOption("");
  await expect(add).toHaveCount(24);
  await page.getByRole("searchbox").fill("Điểm 99");
  await expect.poll(() => requests.at(-1)).toBe("1/24-Điểm 99");
  await expect(page.getByRole("heading", { level: 3 })).toHaveText(["Điểm 99"]);
  expect(requests).toEqual(["1/24", "2/24", "1/24-Huế", "1/24-Điểm 99"]);
  expect(meta).toBe(1);
  await page.goto("/trips/latest/explore?cart=p99");
  await expect(add).toHaveCount(24);
  const cart = page.getByRole("complementary");
  await expect(cart.getByText("Điểm 99", { exact: true })).toBeVisible();
  await expect(cart.locator("img")).toHaveCount(1);
  await expect(cart).toContainText("đ/người");
  expect(requests.slice(4).sort()).toEqual(["1/24", "ids=p99"]);
});

for (const flow of ["Chuyến", "Cart", "Booking", "Tự tạo"] as const) {
  test(flow + " giữ yêu cầu cũ khi mất phản hồi và xác nhận trước khi gửi bản sửa", async ({ page }) => {
    const trip = flow === "Chuyến";
    const cart = flow === "Cart";
    const custom = flow === "Tự tạo";
    await setup(page, !trip);
    const path = trip ? "**/api/trips" : "**/api/trips/latest/activities" + (cart ? "/batch" : "");
    const sent: { requestId: string; title?: string; dayId?: string }[] = [];
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route(path, async r => {
      if (r.request().method() !== "POST") return r.fallback();
      sent.push(r.request().postDataJSON());
      if (sent.length === 1) {
        await gate;
        return r.abort("connectionreset");
      }
      if (sent.length === 2) return r.fulfill({ status: 502, body: "not json" });
      const conflict = sent.length === 3;
      return r.fulfill({ status: 409, json: {
        code: conflict ? "IDEMPOTENCY_CONFLICT" : trip ? "TRIP_DELETED" : "ACTIVITY_DELETED",
        message: conflict ? "Mã đã dùng cho nội dung khác" : "Dữ liệu đã bị xóa",
      } });
    });
    await page.goto(trip ? "/trips/new?destination=Hue" : cart ? "/trips/latest/explore" :
      custom ? "/trips/latest/itinerary" : "/places/" + place.slug + "?tripId=latest");
    const title = page.getByLabel(trip ? "Tên chuyến đi" : "Tên hoạt động");
    if (trip) {
      await title.fill("Đi biển");
      await page.getByLabel("Điểm xuất phát").fill("Huế");
      await page.getByLabel("Phương tiện").fill("Tàu");
    } else if (cart) {
      await page.getByRole("button", { name: "Thêm vào lịch trình", exact: true }).first().click();
    } else if (custom) {
      await page.getByRole("button", { name: /Hoạt động tự tạo/ }).click();
      await title.fill("Đi biển");
    }
    const form = page.locator("form").filter({ has: trip || custom ? title : page.getByLabel("Chọn ngày") });
    const submit = form.locator('button[type="submit"]').last();
    await submit.click();
    await expect.poll(() => sent.length).toBe(1);
    await expect(submit).toBeDisabled();
    await form.evaluate(f => { (f as HTMLFormElement).requestSubmit(); });
    release();
    const retry = form.getByRole("button", { name: "Thử lại đúng yêu cầu cũ" });
    await expect(retry).toBeVisible();
    expect(sent).toHaveLength(1);
    expect(sent[0].requestId).toMatch(/^[a-f0-9-]{36}$/);
    if (trip || custom) await title.fill("Đi núi");
    else await form.getByLabel("Chọn ngày").selectOption({ index: 1 });
    const restart = form.getByRole("button", { name: /Bỏ theo dõi/ });
    await expect(restart).toBeVisible();
    await retry.click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toEqual(sent[0]);
    page.once("dialog", d => d.dismiss());
    await restart.click();
    await expect(retry).toBeVisible();
    expect(sent).toHaveLength(2);
    page.once("dialog", d => d.accept());
    await restart.click();
    await expect(form.getByText("Mã đã dùng cho nội dung khác")).toBeVisible();
    expect(sent[2].requestId).not.toBe(sent[0].requestId);
    if (trip || custom) expect(sent[2].title).toBe("Đi núi");
    else expect(sent[2].dayId).not.toBe(sent[0].dayId);
    await submit.click();
    await expect(form.getByText("Dữ liệu đã bị xóa")).toBeVisible();
    expect(sent[3].requestId).not.toBe(sent[2].requestId);
    await expect(retry).toHaveCount(0);
  });
}

test("Planner đổi ngày sau khi mất phản hồi, không báo đã lưu khi bị từ chối", async ({ page }) => {
  await setup(page, true);
  const sent: { requestId: string; dayId: string; beforeActivityId?: string }[] = [];
  await page.route("**/api/trips/latest/activities", r => {
    sent.push(r.request().postDataJSON());
    if (sent.length === 1) return r.abort("connectionreset");
    return r.fulfill({ status: 409, json: { message: "Hoạt động đã bị xóa", code: "ACTIVITY_DELETED" } });
  });
  await page.goto("/trips/latest/itinerary");
  const planner = page.locator("#planner");
  await planner.getByRole("button", { name: "Thêm " + place.name, exact: true }).click();
  await expect(planner.getByText("Kiểm tra kết nối mạng.")).toBeVisible();
  await planner.getByRole("button", { name: /^Ngày 2 / }).click();
  page.once("dialog", d => d.accept());
  await planner.getByRole("button", { name: /thêm vào cuối Ngày 2/ }).click();
  await expect(planner.getByText("Hoạt động đã bị xóa")).toBeVisible();
  expect(sent).toHaveLength(2);
  expect(sent[1].requestId).not.toBe(sent[0].requestId);
  expect(sent[1].dayId).not.toBe(sent[0].dayId);
  expect(sent[1].beforeActivityId).toBeUndefined();
  await expect(planner.getByText("Thử lại", { exact: true })).toHaveCount(0);
  await planner.getByRole("button", { name: "Đóng", exact: true }).click();
  await expect(planner.getByText("Đã lưu", { exact: true })).toHaveCount(0);
});

const overviewPath = "**/api/trips/latest";
async function packingPage(page: Page, role = "EDITOR") {
  await setup(page, true);
  // Không để PUT /visit tạm dừng polling ngay khi đồng hồ kiểm thử nhảy 16 giây.
  await page.route("**/api/trips", r => r.fulfill({ json: { trips, lastTripId: "latest" } }));
  const data = {
    ...SEED_DATA, role, activities: [], trip: { ...SEED_DATA.trip, id: "latest" },
    notes: [{ ...SEED_DATA.notes[0], content: "Ban đầu" }],
    checklist: [{ ...SEED_DATA.checklist[0], label: "Áo", is_checked: false }],
  };
  await page.route(overviewPath, route => route.fulfill({ json: data }));
  await page.goto("/trips/latest/overview");
  await expect(page.getByRole("heading", { name: "Ghi chú chuyến đi" })).toBeVisible();
  return { data, note: page.getByLabel("Ghi chú 1", { exact: true }), title: page.getByLabel(/^Tên vật dụng/),
    checkbox: page.getByRole("checkbox", { name: "Áo", exact: true }), reload: page.getByRole("button", { name: "Tải lại", exact: true }) };
}

test("Ghi chú chặn đóng tab khi còn nháp hoặc đang lưu, bỏ cảnh báo sau xác nhận", async ({ page }) => {
  await page.clock.install();
  const { note, data } = await packingPage(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(overviewPath + "/notes/" + data.notes[0].id, async r => {
    await gate;
    data.notes[0] = { ...data.notes[0], content: "Đã sửa", version: 2 };
    await r.fulfill({ json: { content: "Đã sửa", version: 2 } });
  });
  const hasWarning = () => page.evaluate(() => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(await hasWarning()).toBe(false);
  try {
    await note.fill("Đã sửa");
    await expect.poll(hasWarning).toBe(true);
    const saving = page.waitForRequest(r => r.method() === "PATCH" && r.url().includes("/notes/"));
    await page.clock.fastForward(500);
    await saving;
    expect(await hasWarning()).toBe(true);
  } finally {
    release();
  }
  await expect.poll(hasWarning).toBe(false);
  await expect(note).toHaveValue("Đã sửa");
});

test("Dừng polling chuyến khi ngoại tuyến, đồng bộ lại đúng chuyến khi có mạng", async ({ page }) => {
  await page.clock.install();
  const { data, note } = await packingPage(page);
  let reads = 0;
  await page.route(overviewPath, r => {
    reads++;
    expect(r.request().headers()["x-place-view"]).toBe("summary");
    return r.fulfill({ json: data });
  });
  await page.context().setOffline(true);
  await expect(page.getByText(/Đang ngoại tuyến/)).toBeVisible();
  await page.clock.fastForward(32000);
  expect(reads).toBe(0);
  data.notes[0].content = "Đã đồng bộ";
  data.notes[0].version++;
  await page.context().setOffline(false);
  await expect(note).toHaveValue("Đã đồng bộ");
  expect(reads).toBe(1);
});

test("Hai xung đột 409 độc lập chặn polling tới khi tải lại từng dòng", async ({ page }) => {
  await page.clock.install();
  const { data, note, checkbox, reload } = await packingPage(page);
  const reads: string[] = [];
  page.on("request", r => {
    const path = new URL(r.url()).pathname;
    if (r.method() === "GET" && /^\/api\/(trips|places|favorites)/.test(path)) reads.push(path);
  });
  await page.route(overviewPath, r => r.fulfill({ json: data }));
  await page.route(overviewPath + "/{notes,checklist}/*", r => r.fulfill({ status: 409, json: { message: "Xung đột" } }));
  await note.fill("Bản nháp");
  await note.blur();
  await expect(reload).toHaveCount(1);
  await checkbox.click();
  await expect(reload).toHaveCount(2);
  await page.clock.fastForward(16000);
  await expect(note).toHaveValue("Bản nháp");
  expect(reads).toEqual([]);
  page.once("dialog", d => d.accept());
  await reload.first().click();
  await expect(reload).toHaveCount(1);
  await page.clock.fastForward(16000);
  expect(reads).toEqual(["/api/trips/latest"]);
  await reload.click();
  await expect(reload).toHaveCount(0);
  // Đợi React chạy cleanup của dòng cuối và đăng ký lại bộ đếm trước khi nhảy giờ.
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.clock.fastForward(16000);
  await expect.poll(() => reads).toEqual(Array(3).fill("/api/trips/latest"));
});

test("Ghi chú và vật dụng giữ nháp khi refetch, kể cả khi vật dụng đã bị xóa", async ({ page }) => {
  const { data, note, title, reload } = await packingPage(page);
  const trigger = page.getByPlaceholder("Thêm đồ cần mang...");
  await trigger.fill("Sạc");
  await page.route(overviewPath + "/checklist", r => r.fulfill({ json: { id: "b", version: 1 } }));
  // Tạm dừng bộ đếm tự lưu. Hoàn tất một mutation khác để ép refetch khi ô nhập vẫn có focus.
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 2000));
  await note.fill("Bản của tôi");
  data.notes[0].content = "Bản từ máy chủ";
  data.notes[0].version++;
  data.checklist[0].label = "Áo mới";
  data.checklist[0].version++;
  const submit = () => trigger.evaluate(el => (el as HTMLInputElement).form!.requestSubmit());
  await submit();
  await page.clock.resume();
  await expect(title).toHaveValue("Áo mới");
  await expect(note).toHaveValue("Bản của tôi");
  await expect(page.getByText(/chỉnh sửa trên máy chủ/)).toBeVisible();
  page.once("dialog", d => d.dismiss());
  await reload.click();
  await expect(note).toHaveValue("Bản của tôi");
  page.once("dialog", d => d.accept());
  await reload.click();
  await expect(note).toHaveValue("Bản từ máy chủ");
  await trigger.fill("Sạc");
  await title.fill("Tên đang sửa");
  data.checklist = [];
  await submit();
  await expect(page.getByText(/Đã bị thành viên khác xóa/)).toBeVisible();
  await expect(title).toHaveValue("Tên đang sửa");
  page.once("dialog", d => d.accept());
  await reload.click();
  await expect(title).toHaveCount(0);
});

test("Ghi chú gõ tiếp khi lưu, xung đột rồi mất mạng không làm mất chữ", async ({ page }) => {
  const { data, note, reload } = await packingPage(page);
  const writes: { expectedVersion: number; content: string }[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const n = data.notes[0];
  await page.route(overviewPath + "/notes/" + n.id, async r => {
    writes.push(r.request().postDataJSON());
    if (writes.length === 1) {
      await gate;
      n.content = "A";
      n.version++;
      return r.fulfill({ json: n });
    }
    if (writes.length === 2) {
      n.content = "C";
      n.version++;
      return r.fulfill({ status: 409, json: { message: "Xung đột" } });
    }
    if (writes.length === 3) return r.abort("connectionreset");
    n.version++;
    n.content = "D";
    return r.fulfill({ json: n });
  });
  await note.fill("A");
  await expect.poll(() => writes.length).toBe(1);
  await note.fill("AB");
  release();
  await expect(page.getByText(/Đã bị thành viên khác chỉnh sửa/)).toBeVisible();
  await expect(note).toHaveValue("AB");
  expect(writes).toEqual([{ expectedVersion: 1, content: "A" }, { expectedVersion: 2, content: "AB" }]);
  page.once("dialog", d => d.accept());
  await reload.click();
  await expect(note).toHaveValue("C");
  await note.fill("D");
  await expect(page.getByText(/Mất kết nối hoặc/)).toBeVisible();
  await expect(note).toHaveValue("D");
  expect(writes[2]).toEqual({ expectedVersion: 3, content: "D" });
  await expect(page.locator("section").filter({ has: note }).getByText("Đã lưu", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Thử lưu lại" }).click();
  await expect.poll(() => writes.length).toBe(4);
  expect(writes[3]).toEqual(writes[2]);
  await expect(reload).toHaveCount(0);
});

test("Checklist không lật ô khi gặp 409, 404 hoặc mất mạng và chỉ thêm một lần", async ({ page }) => {
  const { data, checkbox, reload, title } = await packingPage(page);
  const item = data.checklist[0];
  const bodies: object[] = [];
  await page.route(overviewPath + "/checklist/" + item.id, r => {
    bodies.push(r.request().postDataJSON());
    if (bodies.length === 1) {
      item.version++;
      return r.fulfill({ status: 409, json: { message: "Xung đột" } });
    }
    if (bodies.length === 2) return r.abort("connectionreset");
    data.checklist = [];
    return r.fulfill({ status: 404, json: { message: "Không tìm thấy" } });
  });
  for (const message of [/Đã bị thành viên khác chỉnh sửa/, /Mất kết nối hoặc/, /Đã bị thành viên khác xóa/]) {
    await expect(checkbox).toBeEnabled();
    await checkbox.click();
    await expect(page.getByText(message)).toBeVisible();
    await expect(checkbox).not.toBeChecked();
    await reload.click();
  }
  await expect(title).toHaveCount(0);
  expect(bodies).toEqual([1, 2, 2].map(expectedVersion => ({ isChecked: true, expectedVersion })));
  let added = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(overviewPath + "/checklist", async r => {
    added++;
    await gate;
    return r.fulfill({ json: { id: "new", version: 1 } });
  });
  const input = page.getByPlaceholder("Thêm đồ cần mang...");
  await input.fill("Sạc");
  await input.evaluate(el => {
    const form = (el as HTMLInputElement).form!;
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect.poll(() => added).toBe(1);
  release();
  await expect(input).toHaveValue("");
  expect(added).toBe(1);
});

test("Tổng quan VIEWER chỉ đọc và không tràn ngang", async ({ page }) => {
  const { checkbox, title, note } = await packingPage(page, "VIEWER");
  await expect(checkbox).toBeDisabled();
  await expect(title).toHaveCount(0);
  await expect(note).toHaveCount(0);
  await expect(page.getByText("Ban đầu")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Xóa|Thêm)/ })).toHaveCount(0);
  for (const [width, height] of [[1280, 720], [768, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/trips/latest/itinerary");
  await expect(page.locator("#planner")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
});

test("Polling Tổng quan tự cập nhật dòng sạch và giữ tên vật dụng đang sửa", async ({ page }) => {
  await page.clock.install();
  const { data, title, note, checkbox, reload } = await packingPage(page);
  data.notes[0].content = "Bản mới";
  data.notes[0].version++;
  await page.clock.fastForward(16000);
  await expect(note).toHaveValue("Bản mới");
  await title.fill("Áo khoác");
  data.checklist[0].label = "Áo mưa";
  data.checklist[0].version++;
  data.checklist[0].is_checked = true;
  await page.clock.fastForward(16000);
  await expect(title).toHaveValue("Áo khoác");
  // Chuyển focus trong cùng dòng để polling tiếp tục mà chưa gửi tên mới.
  await page.getByRole("button", { name: "Xóa Áo", exact: true }).focus();
  await page.clock.fastForward(16000);
  await expect(page.getByText(/chỉnh sửa trên máy chủ/)).toBeVisible();
  await expect(title).toHaveValue("Áo khoác");
  await expect(checkbox).not.toBeChecked();
  page.once("dialog", dialog => dialog.accept());
  await reload.click();
  await expect(title).toHaveValue("Áo mưa");
  await expect(page.getByRole("checkbox", { name: "Áo mưa" })).toBeChecked();
});

test("Phục hồi GET trước 60 giây, tiếp tục polling và giữ nháp checklist", async ({ page }) => {
  await page.clock.install();
  const { data, title, note } = await packingPage(page);
  let reads = 0;
  let refreshes = 0;
  await page.route("**/api/auth/refresh", r => {
    refreshes++;
    return r.fulfill({ json: { ok: true } });
  });
  await page.route(overviewPath, r => ++reads === 1 ? r.fulfill({ status: 401, json: {} }) : r.fulfill({ json: data }));
  await title.fill("Chưa lưu");
  await page.getByRole("button", { name: "Xóa Áo", exact: true }).focus();
  data.notes[0].version++;
  data.notes[0].content = "Đã kết nối";
  data.checklist[0].version++;
  data.checklist[0].label = "Áo mới";
  await page.clock.fastForward(16000);
  await expect(note).toHaveValue("Đã kết nối");
  await expect(title).toHaveValue("Chưa lưu");
  await expect(page.getByText(/chỉnh sửa trên máy chủ/)).toBeVisible();
  expect({ reads, refreshes }).toEqual({ reads: 2, refreshes: 1 });
  await page.clock.fastForward(16000);
  await expect.poll(() => reads).toBe(3);
  expect(refreshes).toBe(1);
});

test("Phục hồi danh sách và chi tiết đồng thời chỉ refresh một lần", async ({ page }) => {
  await setup(page, true);
  let refreshes = 0;
  const counts = [0, 0];
  let release!: () => void;
  const both = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/auth/refresh", r => {
    refreshes++;
    return r.fulfill({ json: { ok: true } });
  });
  for (const [i, path] of ["**/api/trips", overviewPath].entries()) {
    await page.route(path, async r => {
      if (++counts[i] > 1) return r.fallback();
      if (counts.every(Boolean)) release();
      await both;
      return r.fulfill({ status: 401, json: {} });
    });
  }
  await page.goto("/trips/latest/overview");
  await expect(page.getByRole("heading", { name: "Ghi chú chuyến đi" })).toBeVisible();
  await expect.poll(() => counts).toEqual([2, 2]);
  expect(refreshes).toBe(1);
});

for (const mode of ["503", "offline", "refresh"]) {
  test("Phục hồi lỗi tạm thời " + mode + " giữ dữ liệu cũ và cho thử lại", async ({ page }) => {
    await page.clock.install();
    const { data, note } = await packingPage(page);
    let fails = true;
    let refreshes = 0;
    await page.route("**/api/auth/refresh", r => {
      refreshes++;
      return r.fulfill({ status: 503, json: {} });
    });
    await page.route(overviewPath, r => !fails ? r.fulfill({ json: data }) : mode === "offline" ?
      r.abort("connectionreset") : r.fulfill({ status: mode === "503" ? 503 : 401, json: {} }));
    await page.clock.fastForward(16000);
    const retry = page.getByRole("button", { name: "Thử lại", exact: true });
    await expect(retry).toBeVisible();
    await expect(note).toHaveValue("Ban đầu");
    await expect(page.getByLabel("Menu tài khoản")).toBeVisible();
    expect(refreshes).toBe(mode === "refresh" ? 1 : 0);
    data.notes[0].content = "Đã kết nối";
    data.notes[0].version++;
    fails = false;
    await retry.click();
    await expect(note).toHaveValue("Đã kết nối");
    await expect(retry).toHaveCount(0);
  });
}

test("Phục hồi PATCH ghi chú cần người dùng xác nhận gửi lại", async ({ page }) => {
  const { data, note } = await packingPage(page);
  const writes: object[] = [];
  let refreshes = 0;
  await page.route("**/api/auth/refresh", r => {
    refreshes++;
    return r.fulfill({ json: { ok: true } });
  });
  await page.route(overviewPath + "/notes/" + data.notes[0].id, r => {
    writes.push(r.request().postDataJSON());
    if (writes.length === 1) return r.fulfill({ status: 401, json: {} });
    data.notes[0].content = "Nháp";
    data.notes[0].version++;
    return r.fulfill({ json: data.notes[0] });
  });
  await note.fill("Nháp");
  const retry = page.getByRole("button", { name: "Thử lưu lại" });
  await expect(retry).toBeVisible();
  await expect(note).toHaveValue("Nháp");
  expect(writes).toEqual([{ content: "Nháp", expectedVersion: 1 }]);
  expect(refreshes).toBe(1);
  await retry.click();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1]).toEqual(writes[0]);
  await expect(retry).toHaveCount(0);
});

test("Phục hồi kiểm tra phiên 503 giữ workspace, không chuyển sang đăng nhập", async ({ page }) => {
  await page.clock.install();
  const { note } = await packingPage(page);
  let fail = true;
  await page.route("**/api/auth/me", r => fail ? r.fulfill({ status: 503, json: {} }) : r.fulfill({ json: { user } }));
  await page.clock.fastForward(61000);
  await expect(page.getByText("Chưa thể kiểm tra phiên đăng nhập.")).toBeVisible();
  await expect(note).toHaveValue("Ban đầu");
  fail = false;
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByText("Chưa thể kiểm tra phiên đăng nhập.")).toHaveCount(0);
  await expect(note).toHaveValue("Ban đầu");
});

test("Nguồn địa điểm, nhãn minh họa và ảnh dự phòng", async ({ page }) => {
  await setup(page);
  const detail = { ...place, images: [], rating: null, review_count: null, ticket_price: null, open_hours: null,
    sourceName: "Nguồn kiểm thử", sourceUrl: "https://example.org/catalog", sourceUpdatedAt: "2026-12-31",
    imageAttribution: "Tác giả kiểm thử" };
  for (const [dataStatus, label] of [["REFERENCE", "Tham khảo"], ["VERIFIED", "Đã xác minh"], ["DEMO", "Dữ liệu mẫu"]]) {
    await page.route("**/api/places/" + place.slug, r => r.fulfill({ json: {
      place: { ...detail, dataStatus, sourceUrl: dataStatus === "DEMO" ? "javascript:alert(1)" : detail.sourceUrl },
      reviews: dataStatus === "DEMO" ? [{ ...SEED_DATA.reviews[0], isSample: true }] : [], nearby_places: [],
    } }), { times: 1 });
    await page.goto("/places/" + place.slug);
    await expect(page.getByText(label, { exact: true })).toBeVisible();
    for (const value of ["Chưa cập nhật giá", "Chưa có dữ liệu", "Chưa có đánh giá", "Chưa có ảnh địa điểm",
      "Cập nhật 31/12/2026", "Ảnh · Tác giả kiểm thử"]) await expect(page.getByText(value, { exact: true })).toBeVisible();
    const source = page.getByRole("link", { name: detail.sourceName });
    if (dataStatus === "DEMO") {
      await expect(source).toHaveCount(0);
      await expect(page.getByText("Đánh giá mẫu (minh họa)")).toBeVisible();
    } else {
      await expect(source).toHaveAttribute("href", detail.sourceUrl);
      await expect(source).toHaveAttribute("rel", "noopener noreferrer");
    }
  }
});

test("Tìm nhanh bỏ phản hồi cũ, hiện đang tải, thử lại và xóa bộ lọc", async ({ page }) => {
  await setup(page);
  let fail = true;
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/places?*", async r => {
    const q = new URL(r.request().url()).searchParams.get("q");
    if (q === "da nang") await hold;
    if (q === "da lat" && fail) {
      fail = false;
      return r.fulfill({ status: 503, json: { message: "Tạm mất kết nối" } });
    }
    const items = q === "rỗng" ? [] : [{ ...place, name: q === "da lat" ? "Ga Đà Lạt" : "Đà Nẵng" }];
    return r.fulfill({ json: { items, hasMore: false } });
  });
  await page.goto("/workspace/explore");
  const input = page.getByRole("searchbox");
  const sent = page.waitForRequest(r => r.url().includes("q=da+nang"));
  await input.fill("da nang");
  await sent;
  await expect(page.getByText("Đang tìm địa điểm…")).toBeVisible();
  await input.fill("da lat");
  await expect(page.getByText(/Tạm mất kết nối/)).toBeVisible();
  await page.getByRole("button", { name: "Thử lại" }).click();
  const titles = page.getByRole("heading", { level: 3 });
  await expect(titles).toHaveText(["Ga Đà Lạt"]);
  release();
  await expect(titles).toHaveText(["Ga Đà Lạt"]);
  await input.fill("rỗng");
  await expect(page.getByText("Không tìm thấy địa điểm phù hợp.")).toBeVisible();
  await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
  await expect(input).toHaveValue("");
});

test("Đổi phương tiện và thứ tự, không nối qua điểm thiếu tọa độ", async ({ page }) => {
  await setup(page, true);
  const items = SEED_DATA.activities.slice(0, 3).map(a => ({ ...a }));
  const path = "**/api/trips/latest";
  await page.route(path, r => r.fulfill({ json: {
    ...SEED_DATA, activities: items, role: "EDITOR", trip: { ...SEED_DATA.trip, id: "latest" },
  } }));
  await page.route(path + "/activities/reorder", r => {
    const { ids } = r.request().postDataJSON();
    for (const a of items) a.order_index = ids.indexOf(a.id) + 1;
    return r.fulfill({ json: { dayVersion: 2 } });
  });
  const urls: string[] = [];
  const points = items.slice(1).map(a => SEED_DATA.places.find(p => p.id === a.place_id)!);
  const coordinates = estimateRoute(points).coordinates;
  await page.route("https://router.project-osrm.org/**", r => {
    urls.push(r.request().url());
    return urls.length === 1 ? r.fulfill({ json: { routes: [{ distance: 27900, duration: 2100, geometry: { coordinates } }] } })
      : r.fulfill({ status: 503 });
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/workspace/itinerary");
  const planner = page.locator("#planner");
  const mode = planner.getByLabel("Phương tiện lộ trình");
  await expect(planner.getByText("27,9 km")).toBeVisible();
  await expect(planner.getByText("Thiếu tọa độ tại 1 điểm, bỏ qua 1 chặng.")).toBeVisible();
  expect(urls[0]).toContain(coordinates.join(";"));
  await mode.selectOption("walking");
  await expect(planner.getByText(/đường chim bay, 5 km/)).toBeVisible();
  await expect(planner.getByText("27,9 km")).toHaveCount(0);
  await expect(planner.getByText(formatDistance(estimateRoute(points, "walking").distanceKm), { exact: true })).toBeVisible();
  await mode.selectOption("driving");
  await expect(planner.getByText("27,9 km")).toBeVisible();
  expect(urls).toHaveLength(1);
  const cards = planner.getByRole("article");
  await cards.nth(1).getByRole("button", { name: /^Sắp xếp/ }).dragTo(cards.nth(2), { steps: 15 });
  await expect(planner.getByText("Ước lượng (Haversine)")).toBeVisible();
  expect(urls.at(-1)).toContain([...coordinates].reverse().join(";"));
  await expect(planner.getByRole("button", { name: "Hoạt động tự tạo" })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
});

for (const [width, height] of [[1280, 720], [1440, 900]]) {
  test(`Sáu màn hình desktop vừa khung ${width}×${height}`, async ({ page }) => {
    await setup(page, true);
    await page.setViewportSize({ width, height });
    const base = "/trips/latest";
    await page.route("**/api/trips/latest", r => r.fulfill({ json: {
      ...SEED_DATA, role: "OWNER", trip: { ...SEED_DATA.trip, id: "latest" },
    } }));
    await page.route("**/api/places/meta", r => r.fulfill({ json: {
      cities: ["Đà Nẵng", "Hội An", "TP. Hồ Chí Minh"], categories: [place.category], total: 2,
    } }));
    const city = page.getByLabel("Thành phố", { exact: true });
    const controls = [
      [base + "/itinerary", page.getByLabel("Phương tiện lộ trình")],
      [base + "/explore", city],
      ["/places/" + place.slug + "?tripId=latest", page.getByRole("heading", { name: place.name, exact: true })],
      [base + "/overview", page.getByText("Tổng quãng đường", { exact: true })],
      [base + "/budget", page.getByRole("button", { name: "Thêm khoản chi", exact: true })],
      [base + "/share", page.getByRole("button", { name: "Gửi lời mời" })],
    ] as const;
    for (const [url, control] of controls) {
      await page.goto(url);
      await expect(control).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => document.fonts.ready);
      if (url.endsWith("/itinerary")) {
        expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height);
        await expect(page.getByText("Thiếu tọa độ tại 1 điểm, bỏ qua 1 chặng.")).toBeVisible();
      }
      if (url.endsWith("/explore")) {
        for (const name of ["Đà Nẵng – Hội An", "TP. Hồ Chí Minh"]) {
          await city.selectOption(name);
          expect(await city.evaluate((el, label) => {
            const style = getComputedStyle(el);
            const ctx = document.createElement("canvas").getContext("2d")!;
            ctx.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
            return ctx.measureText(label).width + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) <= el.clientWidth;
          }, name)).toBe(true);
        }
      }
      if (url.endsWith("/budget")) {
        const table = page.getByRole("table");
        expect(await table.evaluate(el => el.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
        await control.click();
        await expect(page.getByRole("dialog")).toBeInViewport({ ratio: 1 });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth), url).toBeLessThanOrEqual(width);
    }
  });
}
