import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/me", route => route.fulfill({ json: { user: null, providers: ["GOOGLE", "FACEBOOK"] } }));
});

test("đăng nhập, mật khẩu, đường dẫn tiếp tục và cảnh báo OAuth", async ({ page }) => {
  await page.goto("/login?error=oauth_not_configured&provider=google&next=%2Fexplore");
  await expect.poll(() => page.locator("aside img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Chưa cấu hình");
  await expect(page.getByRole("link", { name: "Google" })).toHaveAttribute("href", "/api/auth/google?next=%2Fexplore");
  await expect(page.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", "/api/auth/facebook?next=%2Fexplore");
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
  await expect(page.getByRole("heading", { name: "Kiểm tra email của bạn" })).toBeFocused();
  await page.goto("/reset-password");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Liên kết không hợp lệ");
  await page.goto("/verify-email");
  await expect(page.getByText(/Liên kết không hợp lệ/)).toBeVisible();
  await page.goto("/complete-profile");
  await expect(page.getByRole("textbox", { name: "Email" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lưu và tiếp tục" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
});

test("Đăng nhập lại trên trang dự phòng chỉ hiện lỗi mới và giữ đích đến", async ({ page }) => {
  await page.route("**/api/auth/login", r => r.fulfill({ status: 401, json: {} }));
  await page.goto("/login?error=oauth_cancelled&provider=google&next=%2Finvitations");
  const alerts = page.getByRole("main").getByRole("alert");
  await expect(alerts).toContainText("Bạn đã hủy đăng nhập");
  await page.getByLabel("Email", { exact: true }).fill("qa@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("SaiMatKhau1");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(alerts).toHaveText(["Email hoặc mật khẩu không đúng."]);
  await expect(page).toHaveURL("/login?next=%2Finvitations");
  await expect(page.getByRole("link", { name: /Google/ })).toHaveAttribute("href", "/api/auth/google?next=%2Finvitations");
});
