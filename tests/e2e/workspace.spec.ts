import { test, expect, type Page } from "@playwright/test";
import { session } from "../fixtures/session";
import { SEED_DATA } from "../fixtures/trip";

const place = { ...SEED_DATA.places.find(p => p.id === "place-pho-co-hoi-an")!, slug: "pho-co-hoi-an" };
const user = { id: "u", name: "Hà", email: "me@example.org", emailVerifiedAt: "2026-01-01", avatarUrl: "" };
const trips = [{ id: "latest", title: "Chuyến cập nhật gần nhất " + "tên rất dài ".repeat(10) }, { id: "second", title: "Chuyến thứ hai" }];

async function setup(page: Page, many = false) {
  await session(page, many ? "multi" : "active");
  let saved = false;
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", msg => { if (msg.type() === "error" || /hydration|did not match/i.test(msg.text())) errors.push(msg.text()); });
  await page.route("https://tiles.openfreemap.org/**", route => route.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.route("**/api/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(4);
    const ok = (json: unknown) => route.fulfill({ json });
    if (path === "/invitations") return ok([]);
    if (path === "/auth/me") return ok({ user });
    if (path === "/trips" && request.method() === "POST") return ok({ id: "created" });
    if (path === "/trips") return ok({ trips: many ? trips : [], pendingInvitationsCount: 2 });
    if (path === "/places") return ok([place, { ...SEED_DATA.places[0], id: "another", name: "Điểm thứ hai", slug: "other" }]);
    if (path === "/places/" + place.slug) return ok({ place, reviews: [], nearby_places: [] });
    if (path === "/favorites") return ok(saved ? [place] : []);
    if (path === "/favorites/" + place.id) return ok({ favorite: saved = !saved });
    if (path.startsWith("/trips/")) {
      const id = path.split("/")[2];
      return ok({ ...SEED_DATA, role: "OWNER", activities: [], expenses: [], trip: { ...SEED_DATA.trip, id, title: id } });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  return errors;
}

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
  await expect(page.getByText("Điểm thứ hai")).toBeVisible();
  await layout(page);
  await page.getByText("Lưu yêu thích").first().click();
  await expect(page.getByText("Bỏ lưu")).toBeVisible();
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
  await expect(page).toHaveURL("/trips/second/itinerary");
  await page.getByLabel("Menu tài khoản").click();
  await page.getByRole("link", { name: "Đã lưu" }).click();
  await expect(page.getByRole("navigation").getByText("Khám phá")).toHaveAttribute("href", "/trips/second/explore");
  await page.goto("/login?next=%2Finvitations");
  await expect(page).toHaveURL("/invitations");
});
