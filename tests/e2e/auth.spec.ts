import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/me", route => route.fulfill({ json: { user: null } }));
});

test("đăng nhập, mật khẩu, đường dẫn tiếp tục và cảnh báo OAuth", async ({ page }) => {
  await page.goto("/login?error=oauth_not_configured&provider=google&next=%2Fbudget");
  await expect.poll(() => page.locator("aside img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Chưa cấu hình");
  await expect(page.getByRole("link", { name: "Google" })).toHaveAttribute("href", "/api/auth/google?next=%2Fbudget");
  await expect(page.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", "/api/auth/facebook?next=%2Fbudget");
  await page.getByRole("button", { name: "Hiện mật khẩu" }).click();
  await expect(page.getByLabel("Mật khẩu", { exact: true }).filter({ visible: true })).toHaveAttribute("type", "text");
  await page.getByRole("link", { name: "Đăng ký" }).click();
  await expect(page.getByRole("heading", { name: "Tạo tài khoản" })).toBeVisible();
  await page.getByLabel("Họ tên").fill("Minh Anh");
  await page.getByRole("textbox", { name: "Email" }).fill("qa@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).filter({ visible: true }).fill("Matkhau1");
  await page.getByLabel("Xác nhận mật khẩu", { exact: true }).fill("Matkhau2");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Mật khẩu xác nhận không khớp.");
});

test("khôi phục mật khẩu, liên kết thiếu token và bổ sung hồ sơ", async ({ page }) => {
  await page.route("**/api/auth/forgot-password", route => route.fulfill({ json: { message: "Nếu email tồn tại, liên kết đặt lại đã được tạo." } }));
  await page.goto("/forgot-password");
  await page.getByRole("textbox", { name: "Email" }).fill("qa@example.com");
  await page.getByRole("button", { name: "Gửi liên kết đặt lại" }).click();
  await expect(page.getByText(/kiểm tra hộp thư/)).toBeVisible();
  await page.goto("/reset-password");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Liên kết không hợp lệ");
  await page.goto("/verify-email");
  await expect(page.getByText(/Liên kết không hợp lệ/)).toBeVisible();
  await page.goto("/complete-profile");
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lưu và tiếp tục" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
});

test("thanh điều hướng vừa màn hình và hiện tài khoản thật sau đăng nhập", async ({ page }) => {
  await page.route("**/api/trips", route => route.fulfill({ json: { trips: [], pendingInvitationsCount: 0 } }));
  await page.goto("/demo/overview");
  const header = page.getByRole("banner");
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(header.getByRole("link", { name: "Đăng nhập" })).toBeVisible();
    await expect(header.getByRole("searchbox")).toBeVisible();
    expect(await header.evaluate(el => el.scrollWidth <= el.clientWidth &&
      Array.from(el.querySelectorAll("a, button, input")).filter(e => e.getBoundingClientRect().width)
        .every(e => e.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom))).toBe(true);
  }
  await page.route("**/api/auth/me", route => route.fulfill({ json: {
    user: { id: "qa", email: "qa@example.com", emailVerifiedAt: null, name: "Hà Nguyễn", avatarUrl: "" },
  } }));
  await page.reload();
  await page.getByRole("button", { name: "Menu tài khoản" }).click();
  await expect(page.getByText("qa@example.com")).toBeVisible();
  await expect(page.getByText("Chưa xác minh email")).toBeVisible();
  await expect(page.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
});
