import { test as base, expect, type Page } from "@playwright/test";

// Mỗi lần thử có ngữ cảnh trình duyệt riêng. Giữ dữ liệu khi tải lại trong cùng bài kiểm thử.
const test = base.extend({
  page: async ({ page, baseURL }, runTest) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.location().url.startsWith("https://router.project-osrm.org/") &&
          message.text().includes("net::ERR_INTERNET_DISCONNECTED")) return;
      if (message.type() === "error" || /hydration|did not match|hydrated but/i.test(message.text())) {
        errors.push(message.text());
      }
    });
    await page.addInitScript(() => {
      if (!sessionStorage.getItem("test-initialized")) {
        localStorage.clear();
        sessionStorage.setItem("test-initialized", "1");
      }
    });
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === baseURL) return route.continue();
      if (url.hostname === "tiles.openfreemap.org") {
        return route.fulfill({ json: {
          version: 8, sources: {}, layers: [{ id: "background", type: "background" }],
        } });
      }
      if (url.hostname === "router.project-osrm.org") {
        return route.abort("internetdisconnected");
      }
      errors.push("Yêu cầu mạng ngoài chưa được giả lập: " + url.origin);
      return route.abort();
    });
    await runTest(page);
    expect(errors, "Lỗi trang, console hoặc kết nối ngoài").toEqual([]);
  },
});

const dates = "09/01/2027 – 12/01/2027";

function kpi(page: Page, title: string) {
  return page.locator("main section").filter({ has: page.getByText(title, { exact: true }) }).last();
}

test("SCR-04 · Đường dẫn cũ chuyển đến tổng quan demo đúng ngày và dữ liệu mẫu", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-28T07:00:00Z"));
  await page.goto("/overview");
  await expect(page).toHaveURL(/\/demo\/overview$/);
  await expect(page.getByText("Sắp khởi hành • Còn 12 ngày")).toBeVisible();
  await expect(page.getByText(dates, { exact: false })).toBeVisible();
  for (const value of ["9 điểm đến", "12 hoạt động trong 4 ngày", "12.500.000 đ", "3 / 6"]) {
    await expect(page.getByText(value, { exact: true })).toBeVisible();
  }
});

test("SCR-05 · Công nợ, thêm khoản chi, tải lại và xóa", async ({ page }) => {
  await page.goto("/demo/budget");
  const spent = kpi(page, "Đã chi tiêu");
  await expect(spent).toContainText("12.500.000 đ");
  await expect(spent).toContainText("62,5%");
  await expect(kpi(page, "Còn lại")).toContainText("7.500.000 đ");
  await expect(kpi(page, "Chi phí trung bình/người")).toContainText("3.125.000 đ");
  const transfers = page.getByRole("button", { name: "Đánh dấu đã trả" });
  await expect(transfers).toHaveCount(3);
  for (const [index, [name, amount]] of [
    ["Nguyễn Minh Anh", "1.765.000 đ"], ["Lê Thảo Vy", "1.725.000 đ"], ["Trần Tuấn Kiệt", "1.185.000 đ"],
  ].entries()) {
    const row = transfers.nth(index).locator("../..");
    await expect(row).toContainText(name);
    await expect(row).toContainText("Phạm Hoàng Nam");
    await expect(row.getByText(amount, { exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Thêm khoản chi" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Mô tả").fill("Vé thử nghiệm");
  await dialog.getByLabel("Số tiền (đ)").fill("125000");
  await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
  await expect(spent).toContainText("12.625.000 đ");
  await page.reload();
  await expect(spent).toContainText("12.625.000 đ");
  const item = page.getByRole("row").filter({ hasText: "Vé thử nghiệm" });
  await item.getByRole("button", { name: "Xóa Vé thử nghiệm" }).click();
  await dialog.getByRole("button", { name: "Xác nhận xóa" }).click();
  await expect(item).toHaveCount(0);
  await expect(spent).toContainText("12.500.000 đ");
});

test("SCR-06 · Quyền truy cập, bản xem trước và chia tiền sau khi xác nhận lời mời", async ({ page }) => {
  await page.goto("/demo/share");
  const link = page.getByLabel("Liên kết chuyến đi");
  const prefix = "https://travelplan.vn/trip/da-nang-hoi-an-2027?access=";
  await expect(link).toHaveValue(prefix + "private");
  await page.getByRole("radio", { name: "Công khai" }).click();
  await expect(link).toHaveValue(prefix + "public");
  await page.getByRole("radio", { name: "Riêng tư" }).click();
  await expect(link).toHaveValue(prefix + "private");

  const preview = page.getByRole("article", { name: "Bản xem trước" });
  const cost = page.getByRole("checkbox", { name: "Bao gồm chi phí & bảng ngân sách" });
  const notes = page.getByRole("checkbox", { name: "Bao gồm ghi chú cá nhân" });
  await expect(preview).toContainText("12.500.000 đ");
  await expect(preview).not.toContainText("Check-in khách sạn");
  await cost.uncheck();
  await notes.check();
  await expect(preview).not.toContainText("12.500.000 đ");
  await expect(preview).toContainText("Check-in khách sạn");
  await notes.uncheck();
  await cost.check();
  await expect(preview).not.toContainText("Check-in khách sạn");
  await expect(preview).toContainText("12.500.000 đ");

  const email = page.getByLabel("Email bạn bè");
  const invite = page.getByRole("button", { name: "Gửi lời mời" });
  await email.fill("MINHANH.NGUYEN@gmail.com");
  await invite.click();
  await expect(page.getByText("Email này đã có trong nhóm.").first()).toBeVisible();
  await expect(page.getByText("4 thành viên đã tham gia · 0 lời mời đang chờ")).toBeVisible();
  await email.fill("banmoi@example.com");
  await invite.click();
  await expect(page.getByText("4 thành viên đã tham gia · 1 lời mời đang chờ")).toBeVisible();
  const average = kpi(page, "Chi phí trung bình/người");
  await page.goto("/demo/budget");
  await expect(average).toContainText("3.125.000 đ");
  await page.goto("/demo/share");
  await page.getByRole("button", { name: "Xác nhận tham gia (demo)" }).click();
  await expect(page.getByText("5 thành viên đã tham gia · 0 lời mời đang chờ")).toBeVisible();
  await page.goto("/demo/budget");
  await expect(average).toContainText("2.500.000 đ");
});

test("SCR-02 → SCR-04 · Thêm điểm mới và điểm đã có, chỉ tăng một điểm đến", async ({ page }) => {
  await page.goto("/demo/explore");
  for (const name of ["Cầu Rồng Đà Nẵng", "Biển Mỹ Khê"]) {
    const card = page.getByRole("heading", { name, exact: true }).locator("xpath=ancestor::section[1]");
    await card.getByRole("button", { name: "Thêm vào lịch trình", exact: true }).click();
    await expect(card.getByRole("button", { name: "Đã thêm vào giỏ" })).toBeVisible();
  }
  const cart = page.getByRole("complementary");
  await cart.getByRole("combobox").selectOption("day-4");
  await cart.getByRole("button", { name: "Thêm vào lịch trình ngày" }).click();
  await expect(cart).toContainText("Giỏ địa điểm đã chọn (0)");
  await page.goto("/overview");
  await expect(page.getByText("10 điểm đến")).toBeVisible();
  await expect(page.getByText("14 hoạt động trong 4 ngày")).toBeVisible();
  const day = page.getByRole("listitem").filter({ hasText: "Chợ Hàn & Bay về" });
  await expect(day.getByRole("link", { name: "Cầu Rồng Đà Nẵng" })).toBeVisible();
  await expect(day.getByRole("link", { name: "Biển Mỹ Khê", exact: true })).toBeVisible();
});

test("SCR-03 · Thông tin, ghim MapLibre và liên kết lân cận", async ({ page }) => {
  const response = await page.goto("/places/place-pho-co-hoi-an?mode=demo");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: "Phố cổ Hội An" })).toBeVisible();
  await expect(page.getByText("120.000 đ", { exact: true })).toBeVisible();
  await expect(page.locator(".maplibregl-marker")).toBeVisible();
  await page.getByRole("link", { name: /Chợ đêm Nguyễn Hoàng/ }).click();
  await expect(page).toHaveURL(/\/places\/place-cho-dem-nguyen-hoang\?mode=demo$/);
  await expect(page.getByRole("heading", { level: 1, name: "Chợ đêm Nguyễn Hoàng" })).toBeVisible();
});

test("SCR-01 · Bốn ngày, tuyến dự phòng và lưu hoạt động tự tạo", async ({ page }) => {
  const route = page.waitForEvent("requestfailed", request => new URL(request.url()).hostname === "router.project-osrm.org");
  await page.goto("/demo/itinerary");
  for (const [i, date] of ["09/01", "10/01", "11/01", "12/01"].entries()) {
    await expect(page.getByRole("button", { name: `Ngày ${i+1} (${date})` })).toBeVisible();
  }
  expect((await route).failure()?.errorText).toBe("net::ERR_INTERNET_DISCONNECTED");
  await expect(page.getByText("Ước lượng (Haversine)")).toBeVisible();
  await expect(page.locator(".maplibregl-marker")).toHaveCount(2);
  await page.getByRole("button", { name: "Hoạt động tự tạo" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên hoạt động").fill("Dạo phố thử nghiệm");
  await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
  const time = page.getByLabel("Giờ bắt đầu · Dạo phố thử nghiệm");
  const note = page.getByLabel("Ghi chú · Dạo phố thử nghiệm");
  await time.fill("21:15");
  await time.press("Enter");
  await note.fill("Mang theo áo khoác");
  await note.blur();
  await expect.poll(() => page.evaluate(() => {
    const state = JSON.parse(localStorage.getItem("travelplan:v2:state")!);
    return state.activities.at(-1).note;
  })).toBe("Mang theo áo khoác");
  await page.reload();
  await expect(time).toHaveValue("21:15");
  await expect(note).toHaveValue("Mang theo áo khoác");
  await expect(page.getByText("4 hoạt động", { exact: true })).toBeVisible();
});
