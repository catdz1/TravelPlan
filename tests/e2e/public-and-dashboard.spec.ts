import { test, expect, type Page } from "@playwright/test";
import { SEED_DATA } from "../../src/data/seed";

const slug = "da-nang-hoi-an-mau";
const sample = {
  slug, title: SEED_DATA.trip.title, destination: SEED_DATA.trip.destination, coverImageUrl: SEED_DATA.trip.cover_image_url,
  days: SEED_DATA.days.map(d => ({ dayNumber: d.day_number, title: d.title, date: d.date,
    activities: SEED_DATA.activities.filter(a => a.day_id === d.id).map(a => ({
      title: a.title, orderIndex: a.order_index, cost: a.cost, placeId: a.place_id,
      startTime: a.start_time, durationMinutes: a.duration_minutes,
    })) })),
};
const place = { ...SEED_DATA.places.find(p => p.id === "place-pho-co-hoi-an")!, slug: "pho-co-hoi-an" };
const user = { id: "qa", name: "Hà", email: "ha@example.invalid", emailVerifiedAt: "2026-12-01" };

async function mock(page: Page, signedIn = false) {
  await page.route("https://tiles.openfreemap.org/**", r => r.fulfill({ json: { version: 8, sources: {}, layers: [] } }));
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    const reply = (json: unknown) => route.fulfill({ json });
    if (path === "/api/auth/me") return reply({ user: signedIn ? user : null });
    if (path === "/api/places") return reply([place, SEED_DATA.places[0]]);
    if (path === "/api/places/pho-co-hoi-an") return reply({ place, reviews: SEED_DATA.reviews.filter(r => r.place_id === place.id), nearby_places: [] });
    if (path === "/api/templates") return reply([sample]);
    if (path === "/api/templates/" + slug) return reply(sample);
    if (path === "/api/trips") return reply({ trips: [], pendingInvitationsCount: 0 });
    if (path === "/api/trips/mine") return reply({
      version: 2, role: "VIEWER", trip: { ...SEED_DATA.trip, id: "mine", title: "Chuyến thật" },
      activities: [], days: [], places: [], members: [], notes: [], checklist: [], expenses: [], settlements: [],
    });
    return route.abort();
  });
}

test("trang chủ, bộ lọc và hành trình mẫu từ API công khai", async ({ page }) => {
  await mock(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Lên kế hoạch cho những chuyến đi đáng nhớ" })).toBeVisible();
  await expect(page.getByText(sample.title)).toBeVisible();
  await page.getByLabel("Điểm đến", { exact: true }).fill("Hội An");
  await page.getByLabel("Ngày đi").fill("2027-02-11");
  await page.getByLabel("Ngày về").fill("2027-02-14");
  await expect(page.getByRole("link", { name: "Lên kế hoạch miễn phí" })).toHaveAttribute("href", /start=2027-02-11&end=2027-02-14/);
  await page.getByRole("button", { name: "Khám phá" }).click();
  await expect(page.getByPlaceholder("Tìm địa điểm, thành phố hoặc địa chỉ...")).toHaveValue("Hội An");
  await page.goto("/templates/" + slug);
  await expect(page.getByText(/Tổng dự toán 12.500.000 đ/)).toBeVisible();
  await page.getByText("Sử dụng lịch trình này").click();
  await expect(page).toHaveURL(/\/login\?next=/);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/trips/new?template=" + slug);
});

test("khách gom giỏ, xem địa điểm và mở cổng đăng nhập", async ({ page }) => {
  await mock(page);
  await page.goto("/explore");
  const card = page.getByRole("heading", { name: place.name }).locator("xpath=ancestor::section[1]");
  await card.getByRole("button", { name: "Thêm vào lịch trình" }).click();
  await page.getByRole("button", { name: "Thêm vào chuyến đi" }).click();
  await page.getByRole("button", { name: "Để sau" }).click();
  await card.getByRole("heading").getByRole("link").click();
  await expect(page).toHaveURL(/\/places\/pho-co-hoi-an$/);
  await expect(page.getByText("Đánh giá từ du khách")).toBeVisible();
  await page.getByRole("button", { name: "Lưu yêu thích" }).click();
  const modal = page.getByRole("dialog");
  await expect(modal.getByText("Đăng nhập bằng email")).toHaveAttribute("href", "/login?next=%2Fplaces%2Fpho-co-hoi-an");
  await expect(modal.getByText("Đăng ký miễn phí")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("travelplan:v2:state"))).toBeNull();
});

test("khách được đưa về đăng nhập với đúng đường dẫn", async ({ page }) => {
  await mock(page);
  for (const path of ["/dashboard","/trips/new","/favorites","/trips/mine/overview"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?next=/);
    expect(new URL(page.url()).searchParams.get("next")).toBe(path);
  }
});

test("dashboard mới, form điền sẵn và quyền chỉ xem", async ({ page }) => {
  await mock(page, true);
  await page.goto("/dashboard");
  await expect(page.getByText("Tạo chuyến đi đầu tiên")).toBeVisible();
  await page.goto("/trips/new?destination=Danang&start=2027-01-01&end=2027-01-03");
  await expect(page.getByLabel("Điểm đến")).toHaveValue("Danang");
  await expect(page.getByLabel("Ngày về")).toHaveValue("2027-01-03");
  await page.goto("/trips/mine/overview");
  await expect(page.getByRole("heading", { name: "Chuyến thật" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Chỉnh sửa|Đổi ảnh bìa|Xóa chuyến đi|Thêm/ })).toHaveCount(0);
  await expect(page.getByText("0 điểm đến")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("travelplan:v2:state"))).toBeNull();
});
