import { test, expect, type Page } from "@playwright/test";
import { session } from "../fixtures/session";
import { signToken } from "../../src/server/auth/jwt";

const guest = { user: null, providers: ["GOOGLE"] };
const user = { id: "u", name: "Hà", email: "me@example.org", emailVerifiedAt: null, avatarUrl: "" };
const dialog = (page: Page) => page.getByRole("dialog");
const email = (page: Page) => dialog(page).getByLabel("Email");
const password = (page: Page) => dialog(page).getByLabel("Mật khẩu", { exact: true });
const submit = (page: Page) => dialog(page).locator("button[type=submit]");

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/me", route => route.fulfill({ json: guest }));
});

test("Trang chủ của khách mới không gọi API xác thực", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", req => {
    if (new URL(req.url()).pathname.startsWith("/api/auth/")) calls.push(req.url());
  });
  await page.goto("/");
  await page.getByRole("link", { name: "Câu hỏi thường gặp" }).click();
  await expect(page.locator("#faq")).toBeInViewport();
  expect(calls).toEqual([]);
});

test("Trang chủ tự khôi phục khi cookie access hết hạn, refresh chỉ gửi tới API auth", async ({ page }) => {
  await page.unroute("**/api/auth/me");
  await session(page);
  const refresh = await signToken("refresh", "u", "active");
  await page.context().addCookies([{
    name: "tp_refresh_token", value: refresh.token, domain: "127.0.0.1", path: "/api/auth", httpOnly: true,
  }]);
  // Máy chủ bổ sung dấu hiệu cho phiên cũ. Trình duyệt loại cookie access khi hết hạn.
  const me = await page.request.get("/api/auth/me");
  expect((await me.json()).user.id).toBe("u");
  await page.context().clearCookies({ name: "tp_access_token" });
  const homeCookies = await page.context().cookies(new URL("/", me.url()).href);
  expect(homeCookies).toContainEqual(expect.objectContaining({ name: "tp_refresh_hint", httpOnly: true }));
  expect(homeCookies.some(c => c.name === "tp_refresh_token")).toBe(false);
  let refreshed = 0;
  await page.route("**/api/auth/refresh", async route => {
    expect(route.request().method()).toBe("POST");
    expect(await route.request().headerValue("cookie")).toContain("tp_refresh_token=" + refresh.token);
    refreshed++;
    await session(page);
    await route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/trips", r => r.fulfill({ json: { trips: [], pendingInvitationsCount: 0 } }));
  await page.route("**/api/places", r => r.fulfill({ json: [] }));
  await page.route("**/api/favorites", r => r.fulfill({ json: [] }));
  await page.goto("/");
  await expect(page).toHaveURL("/workspace/itinerary");
  await expect(page.getByLabel("Menu tài khoản")).toBeVisible();
  expect(refreshed).toBe(1);
});

test("Refresh không hợp lệ được dọn một lần, tải lại trang chủ không thử lại", async ({ page }) => {
  await page.unroute("**/api/auth/me");
  await page.context().addCookies([
    { name: "tp_refresh_token", value: "invalid", domain: "127.0.0.1", path: "/api/auth", httpOnly: true },
    { name: "tp_refresh_hint", value: "1", domain: "127.0.0.1", path: "/", httpOnly: true },
  ]);
  let refreshes = 0;
  page.on("request", req => { if (req.url().endsWith("/api/auth/refresh")) refreshes++; });
  const response = page.waitForResponse(res => res.url().endsWith("/api/auth/refresh"));
  await page.goto("/");
  expect((await response).status()).toBe(401);
  await expect.poll(async () => (await page.context().cookies()).filter(c => c.name.startsWith("tp_refresh"))).toHaveLength(0);
  await page.reload();
  await expect(page).toHaveURL("/");
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator("#hero")).toBeVisible();
  expect(refreshes).toBe(1);
});

test("Mở từ các liên kết dự phòng và quay về đúng vị trí", async ({ page }) => {
  await page.goto("/?campaign=summer#faq");
  await page.evaluate(() => document.fonts.ready);
  // Chờ cuộn mượt tới #faq kết thúc trước khi định vị từng liên kết và đo scrollY.
  await page.waitForFunction(() => {
    const faq = document.getElementById("faq");
    return faq && Math.round(faq.getBoundingClientRect().top) === parseFloat(getComputedStyle(faq).scrollMarginTop);
  });
  const links = page.locator('a[href="/login"], a[href="/register"]');
  await expect(links).toHaveCount(9);
  for (const link of await links.all()) {
    await link.evaluate(a => a.scrollIntoView({ block: "center", behavior: "instant" }));
    const scroll = await page.evaluate(() => scrollY);
    const login = (await link.getAttribute("href")) === "/login";
    await link.click();
    await expect(dialog(page)).toHaveAccessibleName(login ? "Đăng nhập" : "Tạo tài khoản");
    await expect(login ? email(page) : dialog(page).getByLabel("Họ và tên")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeHidden();
    await expect(page).toHaveURL("/?campaign=summer#faq");
    await expect(link).toBeFocused();
    await expect.poll(() => page.evaluate(() => new Promise<number>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(scrollY)));
    }))).toBe(scroll);
  }
});

test("Lịch sử, chuyển chế độ, bẫy tiêu điểm, xóa mật khẩu và lỗi", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("banner").getByText("Đăng nhập").click();
  await expect(email(page)).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  const close = dialog(page).getByRole("button", { name: "Đóng" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  const signup = dialog(page).getByRole("button", { name: "Đăng ký miễn phí" });
  await expect(signup).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await email(page).fill(user.email);
  await password(page).fill("test");
  await signup.click();
  await expect(page).toHaveURL("/?auth=register");
  await expect(email(page)).toHaveValue(user.email);
  await expect(password(page)).toHaveValue("");
  await dialog(page).getByLabel("Họ và tên").fill(user.name);
  await password(page).fill("Matkhau1");
  await dialog(page).getByRole("button", { name: "Hiện mật khẩu" }).click();
  await expect(password(page)).toHaveAttribute("type", "text");
  const confirmation = dialog(page).getByLabel("Xác nhận mật khẩu", { exact: true });
  await expect(confirmation).toHaveAttribute("type", "password");
  await confirmation.fill("Matkhau2");
  await submit(page).click();
  await expect(dialog(page).getByRole("alert")).toContainText("không khớp");
  await expect(confirmation).toBeFocused();
  await dialog(page).getByText("Đăng nhập").click();
  await expect(dialog(page).getByRole("alert")).toHaveCount(0);
  await expect(password(page)).toHaveValue("");
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(dialog(page)).toBeHidden();
  await page.goForward();
  await expect(dialog(page)).toHaveAccessibleName("Đăng nhập");
  await expect(email(page)).toHaveValue("");
  await page.mouse.click(6, 6);
  await expect(dialog(page)).toBeHidden();
});

test("Quên mật khẩu, tải lại và đóng khi mở từ URL", async ({ page }) => {
  await page.route("**/api/auth/forgot-password", async route => {
    expect(route.request().postDataJSON()).toEqual({ email: user.email });
    await route.fulfill({ json: { message: "ok" } });
  });
  await page.goto("/?auth=login&next=%2Finvitations&from=footer#faq");
  await email(page).fill(user.email);
  await dialog(page).getByText("Quên mật khẩu?").click();
  await expect(page).toHaveURL(/auth=forgot/);
  await expect(email(page)).toHaveValue(user.email);
  await expect(dialog(page).getByText(/Facebook/)).toHaveCount(0);
  await page.reload();
  await expect(dialog(page)).toHaveAccessibleName("Quên mật khẩu?");
  await email(page).fill(user.email);
  await submit(page).click();
  await expect(dialog(page).getByRole("status")).toContainText("Đã tiếp nhận");
  await expect(dialog(page).getByRole("heading", { name: "Kiểm tra email của bạn" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog(page).getByText("Quay lại đăng nhập")).toBeFocused();
  await dialog(page).getByText("Quay lại đăng nhập").click();
  await expect(email(page)).toHaveValue(user.email);
  await expect(dialog(page).getByRole("link", { name: /Google/ })).toHaveAttribute("href", /next=%2Finvitations/);
  await dialog(page).getByRole("button", { name: "Đóng" }).click();
  await expect(page).toHaveURL("/?from=footer#faq");
  await expect(page.locator('header a[href="/login"]')).toBeFocused();
});

for (const mode of ["login", "register"]) {
  test("Đồng bộ phiên và đích đến sau " + mode, async ({ page }) => {
    let signedIn = false;
    await page.route("**/api/auth/me", route => route.fulfill({ json: signedIn ? { user } : guest }));
    await page.route("**/api/trips", route => route.fulfill({ json: { trips: [], pendingInvitationsCount: 0 } }));
    await page.route("**/api/auth/" + mode, async route => {
      const registration = mode === "register";
      const fields = route.request().postDataJSON();
      expect(Object.keys(fields).sort()).toEqual(registration ? ["confirmPassword", "email", "name", "password"] : ["email", "password"]);
      expect(fields.email).toBe(user.email);
      await session(page);
      signedIn = true;
      await route.fulfill({ json: { user } });
    });
    const signup = mode === "register";
    await page.goto("/?auth=" + mode + (signup ? "&next=%2F%2Fbad.test" : "&next=%2Fworkspace%2Fbudget"));
    if (signup) {
      await dialog(page).getByLabel("Họ và tên").fill(user.name);
      await dialog(page).getByLabel("Xác nhận mật khẩu", { exact: true }).fill("Matkhau1");
    }
    await email(page).fill(user.email);
    await password(page).fill("Matkhau1");
    await submit(page).click();
    await expect(page).toHaveURL(signup ? "/workspace/itinerary" : "/workspace/budget");
    await page.getByLabel("Menu tài khoản").click();
    await expect(page.getByText(user.email)).toBeVisible();
    await expect(page.getByText("Chưa xác minh email")).toBeVisible();
  });
}

test("Khóa khi gửi, lọc lỗi HTTP và cho thử lại", async ({ page }) => {
  let calls = 0;
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  await page.route("**/api/auth/login", async route => {
    calls++;
    await pending;
    await route.fulfill({ status: 401, json: { message: "internal details" } });
  });
  await page.goto("/?auth=login");
  await email(page).fill(user.email);
  await password(page).fill("abc");
  await submit(page).click();
  await expect(submit(page)).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 5);
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByLabel("Đóng")).toBeDisabled();
  finish();
  await expect(dialog(page).getByRole("alert")).toHaveText("Email hoặc mật khẩu không đúng.");
  await expect(submit(page)).toBeEnabled();
  expect(calls).toBe(1);
});

test("Lỗi mật khẩu thay thông báo hủy Google trong hộp thoại", async ({ page }) => {
  await page.route("**/api/auth/login", r => r.fulfill({ status: 401, json: {} }));
  await page.goto("/?auth=login&error=oauth_cancelled&provider=google&next=%2Finvitations");
  const alerts = dialog(page).getByRole("alert");
  await expect(alerts).toContainText("Bạn đã hủy đăng nhập");
  await email(page).fill(user.email);
  await password(page).fill("SaiMatKhau1");
  await submit(page).click();
  await expect(alerts).toHaveText(["Email hoặc mật khẩu không đúng."]);
  await expect(page).toHaveURL("/?auth=login&next=%2Finvitations");
});

test("Lỗi phiên, thử lại và khả năng sử dụng Google, Facebook", async ({ page }) => {
  let requests = 0;
  await page.route("**/api/auth/me", route => ++requests === 1 ? route.abort() : route.fulfill({ json: guest }));
  await page.goto("/?auth=login&next=%2F%2Fevil.test");
  await expect(dialog(page).getByText("Sắp ra mắt")).toHaveCount(0);
  await dialog(page).getByText("Thử lại").click();
  const google = dialog(page).getByRole("link", { name: /Google/ });
  await expect(google).toHaveAttribute("href", "/api/auth/google?next=%2Fworkspace&source=modal");
  await expect(dialog(page).getByRole("button", { name: /Facebook/ })).toBeDisabled();
  await expect(dialog(page).getByText("Sắp ra mắt")).toBeVisible();
  await page.route("**/api/auth/me", route => route.fulfill({ json: { user: null, providers: ["GOOGLE", "FACEBOOK"] } }));
  await page.reload();
  await expect(dialog(page).getByRole("link", { name: /Facebook/ })).toHaveAttribute("href", "/api/auth/facebook?next=%2Fworkspace&source=modal");
  await expect(dialog(page).getByText("Sắp ra mắt")).toHaveCount(0);
});

test("Phiên cần làm mới chỉ xoay một lần khi mở", async ({ page }) => {
  let refreshed = 0;
  await page.route("**/api/auth/me", route => route.fulfill({
    json: refreshed ? { user } : guest, headers: refreshed ? {} : { "X-Session-Renew": "1" },
  }));
  await page.route("**/api/trips", route => route.fulfill({ json: { trips: [], pendingInvitationsCount: 0 } }));
  await page.route("**/api/auth/refresh", async route => {
    refreshed++;
    await session(page);
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto("/?auth=login");
  await expect(page).toHaveURL("/workspace/itinerary");
  expect(refreshed).toBe(1);
});

test("Tám nhãn trên desktop, form một cột ở màn hình hẹp", async ({ page }) => {
  for (const mode of ["register", "login", "forgot"]) {
    await page.goto("/?auth=" + mode);
    const map = dialog(page).getByRole("img", { name: /Bản đồ Việt Nam/ });
    for (const [width, height] of [[1440,900],[1366,768],[1280,720],[390,844]]) {
      await page.setViewportSize({ width, height });
      if (width === 390) await expect(map).toBeHidden();
      else {
        await expect(map).toBeVisible();
        await expect(map.locator("g[text-anchor]")).toHaveCount(8);
        await expect(map.getByText("Phú Quốc", { exact: true })).toHaveCount(1);
        const box = await map.boundingBox();
        expect(box!.width / box!.height).toBeCloseTo(2/3, 2);
      }
      await expect(dialog(page).getByLabel("Đóng")).toBeInViewport();
      expect(await dialog(page).evaluate(d => d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().height <= innerHeight - 35)).toBe(true);
    }
  }
});

test("OAuth giữ khóa khi chuyển hướng, mở lại đúng lỗi và giữ đích khi thử lại", async ({ page }) => {
  let finish!: () => void;
  const pending = new Promise<void>(resolve => { finish = resolve; });
  let googleRequests = 0;
  await page.route("**/api/auth/google?*", async route => {
    googleRequests++;
    await pending;
    await route.fulfill({ status: 302, headers: { location: "/?auth=login&error=oauth_cancelled&provider=google&next=%2Finvitations" } });
  });
  await page.goto("/?auth=register&next=%2Finvitations");
  const google = dialog(page).getByRole("link", { name: /Google/ });
  // Đo ngay trong tài liệu cũ, vì Playwright chờ điều hướng xong mới tra cứu DOM.
  let record!: (locked: boolean) => void;
  const result = new Promise<boolean>(resolve => { record = resolve; });
  await page.exposeFunction("recordLock", record);
  await google.evaluate(link => link.addEventListener("click", () => {
    requestAnimationFrame(() => {
      const modal = document.querySelector<HTMLDialogElement>("dialog:modal");
      const cancelled = modal && !modal.dispatchEvent(new Event("cancel", { cancelable: true }));
      const locked = !!(cancelled && modal.querySelector<HTMLButtonElement>('button[aria-label="Đóng"]')?.disabled);
      (window as Window & { recordLock?: (value: boolean) => void }).recordLock?.(locked);
    });
  }, { once: true }));
  const click = google.click();
  try { expect(await result).toBe(true); }
  finally { finish(); }
  await click;
  await expect(dialog(page)).toHaveAccessibleName("Đăng nhập");
  await expect(dialog(page).getByRole("alert")).toContainText("Bạn đã hủy đăng nhập");
  await expect(dialog(page).getByLabel("Đóng")).toBeEnabled();
  await expect(google).toHaveAttribute("href", "/api/auth/google?next=%2Finvitations&source=modal");
  expect(googleRequests).toBe(1);
  await dialog(page).getByText("Đăng ký miễn phí").click();
  await expect(dialog(page).getByRole("alert")).toHaveCount(0);
  await expect(page).toHaveURL("/?auth=register&next=%2Finvitations");
});
