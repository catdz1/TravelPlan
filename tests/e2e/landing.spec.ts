import { test, expect } from "@playwright/test";

test("Câu hỏi thường gặp có thể mở và thu gọn", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Xem tính năng" }).click();
  await expect(page.locator("#features")).toBeInViewport();
  await page.getByRole("link", { name: "Câu hỏi thường gặp" }).click();
  const buttons = page.locator("#faq button");
  await expect(buttons).toHaveCount(8);
  const answer = page.locator("#answer-0");
  await expect(answer).toBeVisible();
  await expect(answer).toHaveText("TravelPlan là nền tảng hỗ trợ lập kế hoạch du lịch cá nhân và nhóm. Bạn có thể khám phá địa điểm, xây dựng lịch trình, quản lý ngân sách, chia tiền và cộng tác cùng bạn bè trong một không gian duy nhất.");
  await expect(buttons.first()).toHaveAttribute("aria-expanded", "true");
  for (let i = 1; i < 8; i++) {
    const trigger = buttons.nth(i);
    const id = await trigger.getAttribute("aria-controls");
    const panel = page.locator("#" + id);
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(panel).toBeVisible();
    await expect(answer).toBeHidden();
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(panel).toBeHidden();
  }
});

test("Hộp thoại hỗ trợ và pháp lý giữ tiêu điểm, đóng bằng nút hoặc Escape", async ({ page }) => {
  await page.goto("/");
  const names = ["Trung tâm trợ giúp", "Liên hệ", "Gửi phản hồi", "Điều khoản sử dụng", "Chính sách bảo mật", "Chính sách Cookie"];
  for (const [i, name] of names.entries()) {
    const trigger = page.getByRole("button", { name, exact: true });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name });
    const close = dialog.getByRole("button", { name: "Đóng" });
    await expect(close).toBeFocused();
    if (i % 2) await page.keyboard.press("Escape");
    else await close.click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  }
});

test("Trang chủ vừa khung desktop, tiêu đề hai dòng và lộ trình không bị che", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" || /hydration|did not match/i.test(m.text())) errors.push(m.text()); });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator(".map-marker").first()).toBeVisible();
  for (const [width, height] of [[1280, 800], [1440, 900], [1536, 1024]]) {
    await page.setViewportSize({ width, height });
    const layout = await page.locator(".preview").evaluate(preview => {
      const card = preview.querySelector(".floating-budget")!.getBoundingClientRect();
      const markers = [...preview.querySelectorAll(".map-marker")].map(el => el.getBoundingClientRect());
      const lines = (el: Element) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
      return {
        title: lines(document.querySelector("h1")!), description: lines(document.querySelector(".coast p")!),
        fits: document.documentElement.scrollWidth <= innerWidth && card.right <= innerWidth && (innerWidth < 1536 || card.bottom <= innerHeight),
        clear: markers.filter(m => m.right <= card.left || m.bottom <= card.top).length,
      };
    });
    expect(layout, String(width)).toEqual({ title: 2, description: 2, fits: true, clear: 3 });
  }
  expect(errors).toEqual([]);
});
