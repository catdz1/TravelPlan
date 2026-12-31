import { test, expect } from "@playwright/test";
import { session } from "../fixtures/session";
import { SEED_DATA } from "../fixtures/trip";

const hidden = /Dùng thử|Xem thử|Xem mẫu|Lịch trình mẫu|Dùng mẫu|Nhân bản mẫu/i;

test("Trang giới thiệu chỉ dẫn khách đến đăng nhập và đăng ký", async ({ page }) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  page.on("request", r => { if (r.url().includes("/api/")) requests.push(r.url()); });
  const response = await page.goto("/");
  expect(response?.headers()["cache-control"]).toContain("no-store");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link")).toHaveText(["TravelPlan", "Đăng nhập", "Đăng ký miễn phí"]);
  await expect(header.getByRole("searchbox")).toHaveCount(0);
  await expect(header.locator("nav,button")).toHaveCount(0);
  await expect(header).not.toContainText(/Khám phá|Trang chủ/);
  await expect(page.locator("body")).not.toContainText(hidden);
  await expect(page.getByText("Bắt đầu miễn phí")).toHaveAttribute("href", "/register");
  await expect(page.locator("article")).toHaveCount(6);
  await expect(page.locator("ol li")).toHaveCount(3);
  expect(await page.locator("a").evaluateAll(links => links.every(a => ["/", "/login", "/register", "#features", "#how-it-works", "#faq"].includes(a.getAttribute("href") ?? "")))).toBe(true);
  await expect(page.locator("header, main section, main figure.preview, footer")).toHaveCount(11);
  await expect(page.locator("figure")).toHaveCount(4);
  await expect(page.locator("figure :is(a,button,input,select,[tabindex])")).toHaveCount(0);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test("Chuyển hướng trên server trước khi tải trang và kiểm tra độc lập API địa điểm", async ({ request, page }) => {
  for (const path of ["/workspace", "/workspace/itinerary", "/workspace/explore", "/dashboard", "/favorites", "/explore", "/places/ba-na-hills", "/trips/new", "/invitations",
    "/trips/abc/overview", "/trips/abc/itinerary", "/trips/abc/budget", "/trips/abc/share", "/invitations?token=abc"]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers()["cache-control"]).toContain("no-store");
    const target = new URL(response.headers().location, response.url());
    expect(target.pathname).toBe("/login");
    expect(target.searchParams.get("next")).toBe(path);
    await page.goto(path);
    await expect(page).toHaveURL("/login?next=" + encodeURIComponent(path));
  }
  const rsc = await request.get("/trips/abc/overview?_rsc=key", { headers: { RSC: "1" }, maxRedirects: 0 });
  expect(rsc.status()).toBe(307);
  expect(await rsc.text()).not.toContain("members");
  for (const path of ["/api/places", "/api/places/meta", "/api/places/ba-na-hills", "/api/trips", "/api/invitations", "/api/favorites"]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(401);
    expect(res.headers()["cache-control"]).toContain("no-store");
  }
});

test("Đường dẫn đã bỏ trả HTTP 404", async ({ request }) => {
  for (const path of ["/s", "/demo", "/demo/itinerary", "/demo/budget", "/demo/share", "/demo/explore", "/demo/overview",
    "/templates/da-nang-hoi-an-mau", "/api/templates", "/api/templates/da-nang-hoi-an-mau"]) {
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(404);
  }
});

test("Phiên đã thu hồi không được dùng lại", async ({ page }) => {
  await session(page, "revoked");
  const response = await page.request.get("/dashboard", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toContain("/login?next=");
  expect((await page.request.get("/", { maxRedirects: 0 })).status()).toBe(200);
});

test("Phiên hợp lệ mở lịch trình trống, tạo chuyến trống và truy cập các màn tài khoản", async ({ page }) => {
  await session(page);
  const state = structuredClone(SEED_DATA);
  const item = { ...state.places.find(p => p.id === "place-pho-co-hoi-an")!, slug: "pho-co-hoi-an" };
  const base = "/trips/" + state.trip.id;
  const issues: string[] = [];
  await page.route("https://tiles.openfreemap.org/**", route => route.fulfill({ json: {
    version: 8, sources: {}, layers: [{ id: "background", type: "background" }],
  } }));
  await page.route("https://router.project-osrm.org/**", route => route.fulfill({ json: { routes: [] } }));
  page.on("pageerror", e => issues.push(e.message));
  page.on("console", m => { if (/hydration|hydrated/i.test(m.text())) issues.push(m.text()); });
  await page.route("**/api/**", route => {
    const req = route.request();
    const path = new URL(req.url()).pathname.slice(4);
    const ok = (json: unknown) => route.fulfill({ json });
    if (path === "/auth/me") return ok({ user: { id: "u", name: "Hà", email: "me@example.org", emailVerifiedAt: "2026-01-01", avatarUrl: "" } });
    if (path === "/trips" && req.method() === "POST") {
      expect(req.postDataJSON()).not.toHaveProperty("templateSlug");
      state.trip.title = req.postDataJSON().title;
      return ok({ id: state.trip.id });
    }
    if (path === "/trips") return ok({ trips: [], pendingInvitationsCount: 0 });
    if (path === base) return ok({ ...state, role: "OWNER" });
    if (path === "/places/meta") return ok({ cities: [item.city], categories: [item.category], total: 1 });
    if (path === "/places" || path === base + "/suggestions") return ok({ items: [item], cities: [item.city], hasMore: false });
    if (path === "/favorites") return ok([item]);
    if (path === "/places/" + item.slug) return ok({ place: item, reviews: [], nearby_places: [] });
    return route.fulfill({ status: 404, json: {} });
  });
  for (const path of ["/", "/login", "/register", "/dashboard", "/workspace", "/login?next=%2Fdashboard", "/register?next=%2F"]) {
    const response = await page.request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location).toContain("/workspace/itinerary");
    await page.goto(path);
    await expect(page).toHaveURL("/workspace/itinerary");
  }
  await expect(page.locator("body")).not.toContainText(hidden);
  await expect(page.locator("body")).not.toContainText("Chuyến đi của tôi");
  await expect(page.getByText("Xin chào, Hà!")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Bạn muốn đi đâu\s*tiếp theo\?/);
  await page.getByRole("main").getByRole("link", { name: "Tạo chuyến đi" }).click();
  await expect(page).toHaveURL("/trips/new");
  await expect(page.locator("body")).not.toContainText(hidden);
  for (const [name, value] of [["Tên chuyến đi", "Đi cùng bạn"], ["Điểm đến", "Huế"], ["Điểm xuất phát", "Hà Nội"], ["Phương tiện", "Tàu"]]) {
    await page.getByLabel(name, { exact: true }).fill(value);
  }
  await page.getByRole("button", { name: "Tạo chuyến đi" }).click();
  await expect(page).toHaveURL(base + "/itinerary");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Đi cùng bạn");
  await page.goto(base + "/overview");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Đi cùng bạn");
  await page.goto(base + "/explore");
  await expect(page.getByRole("heading", { name: item.name })).toBeVisible();
  await page.goto("/explore");
  await page.getByRole("heading", { name: item.name }).getByRole("link").click();
  await expect(page).toHaveURL("/places/pho-co-hoi-an");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(item.name);
  await page.goto("/favorites");
  await expect(page.getByRole("heading", { name: item.name })).toBeVisible();
  await page.getByRole("button", { name: "Menu tài khoản" }).click();
  await expect(page.getByText("me@example.org")).toBeVisible();
  expect(issues).toEqual([]);
});
