import { test, expect, type Page } from "@playwright/test";
import { session } from "../fixtures/session";
import { tabTo } from "../fixtures/keyboard";
import { SEED_DATA } from "../fixtures/trip";

const trip = SEED_DATA.trip.id;
const base = "/trips/" + trip;
const token = "a".repeat(64);
const user = { id: "u", email: "me@example.org", emailVerifiedAt: "2026-01-01", name: "Hà", avatarUrl: "" };

async function mock(page: Page, role = "OWNER") {
  await session(page);
  const data = structuredClone(SEED_DATA);
  data.members = data.members.filter(m => m.invite_status === "accepted").slice(0, 2);
  data.members.forEach((m, i) => {
    m.role = i ? "editor" : "owner";
    m.is_current_user = i === (role === "OWNER" ? 0 : 1);
    m.email = m.is_current_user ? user.email : role === "OWNER" ? "second@example.org" : "";
  });
  data.trip.share_access = "private";
  data.trip.share_url = "";
  data.expenses = role === "VIEWER" ? [{ ...data.expenses[0], payer_id: data.members[0].id, participant_ids: [] }] : [];
  data.settlements = [];
  const calls: string[] = [];
  let pending = false;
  let received = true;
  await page.route("**/api/**", async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.slice(4);
    const method = request.method();
    const body = request.postDataJSON();
    calls.push(method + " " + path);
    const ok = (json: unknown) => route.fulfill({ json });
    if (path === "/auth/me") return ok({ user });
    if (path === "/trips") return ok({ trips: [], pendingInvitationsCount: Number(received) });
    if (path === base) return ok({ ...data, role });
    if (path === "/invitations") return ok(received ? [{ id: "i", trip: { title: "Hà Nội" },
      inviter: { name: "An" }, role: "EDITOR", expiresAt: "2027-04-03T10:00:00Z" }] : []);
    if (path.startsWith("/invitations/")) {
      if (path === "/invitations/accept") expect(body.token).toBe(token);
      received = false;
      return ok({ tripId: trip });
    }
    const part = path.slice(base.length);
    if (part === "/expenses" || part === "/expenses/e") {
      if (method === "DELETE") {
        expect(body).toEqual({ expectedVersion: 2 });
        data.expenses = [];
      }
      else {
        if (method === "PATCH") expect(body.expectedVersion).toBe(1);
        expect(body.participantMemberIds).toEqual(data.members.map(m => m.id));
        data.expenses = [{ id: "e", version: method === "PATCH" ? 2 : 1, trip_id: trip, description: body.description, date: body.date,
          payer_id: body.payerMemberId, participant_ids: body.participantMemberIds, amount: body.amount,
          status: "paid", category: "Lưu trú" }];
      }
    } else if (part === "/settlements" || part === "/settlements/s") {
      data.settlements = method === "DELETE" ? [] : [{ id: "s", trip_id: trip, settled_at: "2027-01-01",
        from_member_id: body.fromMemberId, to_member_id: body.toMemberId, amount: body.amount }];
    } else if (part === "/share") {
      data.trip.share_access = body.access === "PRIVATE" ? "private" : "public";
      data.trip.share_url = body.access === "PRIVATE" ? "" : "https://example.org/s/" + (body.regenerate ? "b".repeat(64) : token);
    } else if (part.startsWith("/invitations")) {
      if (method === "GET") return ok(pending ? [{ id: "n", email: "new@example.org", role: "EDITOR", status: "PENDING" }] : []);
      if (method === "POST") expect(body).toEqual({ role: "EDITOR", email: "new@example.org" });
      pending = method === "POST";
    } else if (part.startsWith("/members/")) {
      if (method === "DELETE") return route.fulfill({ status: 409, json: { message: "Thành viên còn công nợ." } });
      data.members[1].role = body.role.toLowerCase();
    } else return route.fulfill({ status: 404, json: {} });
    return ok({ ok: true });
  });
  return calls;
}

test("Bàn phím ghi chi phí, giữ và trả focus khi đóng", async ({ page }) => {
  await mock(page);
  await page.goto(base + "/budget");
  const open = page.getByRole("button", { name: "Thêm khoản chi", exact: true });
  await tabTo(page, open);
  const dialog = page.getByRole("dialog");
  const close = dialog.getByRole("button", { name: "Đóng" });
  const save = dialog.getByText("Lưu thay đổi");
  for (const exit of ["Escape", "Đóng", "Hủy"]) {
    await page.keyboard.press("Enter");
    await expect(dialog.locator('input[type="date"]')).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(save).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    if (exit === "Hủy") await tabTo(page, dialog.getByText("Hủy"));
    await page.keyboard.press(exit === "Escape" ? exit : "Space");
    await expect(open).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await tabTo(page, save);
  await page.keyboard.press("Enter");
  const field = dialog.getByPlaceholder("Nhập nội dung khoản chi");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAccessibleDescription("Nhập mô tả khoản chi.");
  await tabTo(page, field);
  await page.keyboard.type("Phong");
  await tabTo(page, dialog.getByRole("spinbutton"));
  await page.keyboard.type("90001");
  await tabTo(page, save);
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Sửa Phong")).toBeVisible();
});

test("Ngoại tuyến giữ nháp chi phí và cho gửi lại khi có mạng", async ({ page }) => {
  await mock(page);
  await page.goto(base + "/budget");
  await page.getByRole("button", { name: "Thêm khoản chi", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const field = dialog.getByPlaceholder("Nhập nội dung khoản chi");
  await field.fill("Vé tàu");
  await dialog.getByRole("spinbutton").fill("120000");
  await page.route("**/api" + base + "/expenses", r => r.abort("internetdisconnected"), { times: 1 });
  await page.context().setOffline(true);
  await dialog.getByText("Lưu thay đổi").click();
  await expect(dialog.getByRole("alert").filter({ hasText: "Mất kết nối" })).toBeVisible();
  await expect(dialog.getByText(/Ngoại tuyến/)).toBeVisible();
  await expect(field).toHaveValue("Vé tàu");
  await expect(page.getByText("Đã lưu trên máy chủ")).toHaveCount(0);
  await page.context().setOffline(false);
  await dialog.getByRole("button", { name: "Thử lại" }).click();
  await expect(page.getByLabel("Sửa Vé tàu")).toBeVisible();
});

test("Bàn phím gửi lời mời, thử lại sau lỗi máy chủ", async ({ page }) => {
  await mock(page);
  let fail = true;
  await page.route("**/api" + base + "/invitations", r => {
    if (r.request().method() !== "POST" || !fail) return r.fallback();
    fail = false;
    return r.fulfill({ status: 503, json: { message: "Chưa gửi được lời mời." } });
  });
  await page.goto(base + "/share");
  await tabTo(page, page.getByLabel("Email người nhận"));
  await page.keyboard.type("new@example.org");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Quyền lời mời")).toBeFocused();
  await page.keyboard.press("Home");
  await tabTo(page, page.getByText("Gửi lời mời", { exact: true }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "Chưa gửi được" })).toBeVisible();
  await expect(page.getByText(/Đã lưu trên máy chủ|Đã lưu quyền chia sẻ|Đã gửi lời mời/)).toHaveCount(0);
  await tabTo(page, page.getByRole("button", { name: "Thử lại" }));
  await page.keyboard.press("Enter");
  await expect(page.getByText("Đã gửi lời mời.")).toBeVisible();
});

for (const role of ["OWNER", "EDITOR"]) test(role + " quản lý khoản chi và tất toán", async ({ page }) => {
  const calls = await mock(page, role);
  await page.goto(base + "/budget");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ngân sách chuyến đi");
  await expect(page.getByRole("button", { name: "Thêm khoản chi", exact: true })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Mời bạn đồng hành" })).toHaveCount(0);
  await page.getByText("Thêm khoản chi").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Nhập nội dung khoản chi").fill("Phòng");
  await dialog.getByRole("spinbutton").fill("90001");
  await dialog.getByText("Lưu thay đổi").click();
  await page.getByLabel("Sửa Phòng").click();
  await dialog.getByPlaceholder("Nhập nội dung khoản chi").fill("Khách sạn");
  await dialog.getByText("Lưu thay đổi").click();
  await expect(page.getByLabel("Sửa Khách sạn")).toBeVisible();
  await page.getByText("Đánh dấu đã trả").click();
  await page.getByText("Hoàn tác", { exact: true }).click();
  await expect(page.getByText("Đánh dấu đã trả")).toBeVisible();
  await page.getByLabel("Xóa Khách sạn").click();
  await dialog.getByText("Xác nhận xóa").click();
  await expect(page.getByLabel("Sửa Khách sạn")).toHaveCount(0);
  expect(calls.filter(c => c.startsWith("GET /places"))).toEqual([]);
  expect(calls).toContain("PATCH " + base + "/expenses/e");
  expect(calls).toContain("DELETE " + base + "/settlements/s");
});

test("Khoản chờ chỉ có trong nhật ký cho đến khi xác nhận", async ({ page }) => {
  await mock(page);
  const members = SEED_DATA.members.slice(0, 2);
  const expense = { ...SEED_DATA.expenses[0], amount: 120000, payer_id: members[0].id,
    participant_ids: members.map(m => m.id), status: "pending" };
  await page.route("**/api" + base, route => route.fulfill({
    json: { ...SEED_DATA, role: "OWNER", members, expenses: [expense] },
  }));
  await page.route("**/api" + base + "/expenses/" + expense.id, route => {
    expect(route.request().method()).toBe("PATCH");
    expect(route.request().postDataJSON()).toEqual({ status: "PAID", expectedVersion: 1 });
    expense.version++;
    expense.status = "paid";
    return route.fulfill({ json: { id: expense.id } });
  });
  await page.goto(base + "/budget");
  const waiting = page.getByText(/Chờ xác nhận · 1 khoản · 120.000 đ/);
  await expect(waiting).toBeVisible();
  await expect(page.getByText("Tổng chi tiêu thực tế 0 đ")).toBeVisible();
  await expect(page.getByText("Không có khoản nào cần chuyển.")).toBeVisible();
  await page.getByRole("button", { name: "Chờ xác nhận" }).click();
  await expect(waiting).toHaveCount(0);
  await expect(page.getByText("Tổng chi tiêu thực tế 120.000 đ")).toBeVisible();
  await expect(page.getByText("Cần nhận lại: 60.000 đ")).toBeVisible();
  await page.goto(base + "/overview");
  await expect(page.getByText(/Còn lại 19.880.000 đ/)).toBeVisible();
});

test("Hai lần trả cùng số tiền vẫn tất toán và hoàn tác đúng bản ghi", async ({ page }) => {
  await mock(page);
  const members = SEED_DATA.members.slice(0, 2);
  const [to, from] = members;
  const expense = { ...SEED_DATA.expenses[0], amount: 200000, payer_id: to.id, participant_ids: [from.id, to.id] };
  const half = { id: "first", trip_id: trip, from_member_id: from.id, to_member_id: to.id,
    amount: 50000, settled_at: "2027-01-01" };
  const settlements = [half];
  await page.route("**/api" + base, route => route.fulfill({
    json: { ...SEED_DATA, role: "OWNER", members, expenses: [expense], settlements },
  }));
  await page.route("**/api" + base + "/settlements", route => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ requestId: expect.stringMatching(/^[0-9a-f-]{36}$/), fromMemberId: from.id, toMemberId: to.id, amount: 50000 });
    settlements.unshift({ ...half, id: "second" });
    return route.fulfill({ json: { id: "second" } });
  });
  await page.route("**/api" + base + "/settlements/second", route => {
    expect(route.request().method()).toBe("DELETE");
    settlements.shift();
    return route.fulfill({ json: { id: "second" } });
  });
  await page.goto(base + "/budget");
  const due = page.getByText("Cần nhận lại: 50.000 đ", { exact: true });
  const pay = page.getByRole("button", { name: "Đánh dấu đã trả" });
  await expect(due).toBeVisible();
  await pay.click();
  await expect(page.getByText("Không có khoản nào cần chuyển.")).toBeVisible();
  await expect(pay).toHaveCount(0);
  await expect(page.getByText("Cần nhận lại: 0 đ", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Hoàn tác" }).first().click();
  await expect(due).toBeVisible();
  expect(settlements).toEqual([half]);
});

test("VIEWER xem ngân sách và quyền, chỉ có thể tự rời chuyến", async ({ page }) => {
  const calls = await mock(page, "VIEWER");
  await page.goto(base + "/budget");
  await expect(page.getByText("Chia tiền nhóm")).toBeVisible();
  await expect(page.getByRole("button", { name: /Thêm khoản chi|Đánh dấu đã trả|Sửa |Xóa / })).toHaveCount(0);
  await page.goto(base + "/share");
  await expect(page.getByText("Rời chuyến đi")).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.getByText("Gửi lời mời")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sao chép liên kết mời" })).toHaveCount(0);
  expect(calls).not.toContain("GET " + base + "/invitations");
});

test("Chỉ chủ chuyến có thể mời khi chưa có người đồng hành", async ({ page }) => {
  await mock(page);
  const data = structuredClone(SEED_DATA);
  data.expenses = [];
  data.settlements = [];
  data.members = [data.members[0], { ...data.members[1], invite_status: "pending" }];
  let role = "OWNER";
  await page.route("**/api" + base, route => route.fulfill({ json: { ...data, role } }));
  await page.goto(base + "/budget");
  const invite = page.getByRole("link", { name: "Mời bạn đồng hành" });
  await expect(invite).toHaveAttribute("href", base + "/share");
  await invite.click();
  await expect(page.getByLabel("Email người nhận")).toBeVisible();
  for (role of ["EDITOR", "VIEWER"]) {
    await page.goto(base + "/budget");
    await expect(page.getByText("Chuyến đi hiện có một thành viên")).toBeVisible();
    await expect(invite).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Thêm khoản chi" })).toHaveCount(role === "EDITOR" ? 1 : 0);
  }
});

test("Bản xem trước và bản in chỉ ghi số ngày một lần", async ({ page }) => {
  await mock(page);
  const data = structuredClone(SEED_DATA);
  data.days[0].title = "Ngày 1";
  data.days[1].title = "  ";
  data.days[2].title = "Khám phá trung tâm";
  await page.route("**/api" + base, route => route.fulfill({ json: { ...data, role: "OWNER" } }));
  await page.goto(base + "/share");
  const headings = page.getByRole("article", { name: "Bản xem trước" }).locator("li > div:first-child");
  for (const media of ["screen", "print"] as const) {
    await page.emulateMedia({ media });
    await expect(headings.nth(0)).toHaveText(/^Ngày 1\s*09\/01$/);
    await expect(headings.nth(1)).toHaveText(/^Ngày 2\s*10\/01$/);
    await expect(headings.nth(2)).toHaveText(/^Ngày 3 — Khám phá trung tâm\s*11\/01$/);
  }
});

test("Liên kết mời mở hộp thư và cho phép sao chép thủ công khi trình duyệt chặn", async ({ page }) => {
  await mock(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    document.execCommand = () => false;
  });
  await page.goto(base + "/share");
  await page.getByRole("button", { name: "Sao chép liên kết mời" }).click();
  await expect(page.getByLabel("Liên kết đến hộp thư lời mời")).toHaveValue(new URL("/invitations", page.url()).href);
});

test("OWNER tạo và thu hồi liên kết, mời, phân quyền và nhận lỗi công nợ", async ({ page }) => {
  await mock(page);
  await page.goto(base + "/share");
  await page.getByLabel("Công khai", { exact: true }).click();
  await expect(page.getByLabel("Công khai", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Liên kết chuyến đi")).toHaveValue(new RegExp(token));
  await page.getByText("Tạo lại liên kết").click();
  await page.getByText("Xác nhận tạo lại").click();
  await expect(page.getByLabel("Liên kết chuyến đi")).toHaveValue(/b{64}/);
  await page.getByLabel("Riêng tư", { exact: true }).click();
  await expect(page.getByLabel("Riêng tư", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Liên kết chuyến đi")).toHaveCount(0);
  await page.getByLabel("Email người nhận").fill("New@example.org");
  await page.getByLabel("Quyền lời mời").selectOption("EDITOR");
  await page.getByText("Gửi lời mời").click();
  await expect(page.getByText("new@example.org")).toBeVisible();
  await page.getByText("Thu hồi", { exact: true }).click();
  await expect(page.getByText("new@example.org")).toHaveCount(0);
  await page.getByLabel(/^Quyền của/).selectOption("VIEWER");
  await expect(page.getByLabel(/^Quyền của/)).toHaveValue("VIEWER");
  await page.getByText("Xóa", { exact: true }).click();
  await page.getByRole("dialog").getByText("Xác nhận").click();
  await expect(page.getByText("Thành viên còn công nợ.")).toBeVisible();
});

for (const link of [false, true]) test("Nhận lời mời " + (link ? "từ liên kết" : "từ chuông"), async ({ page }) => {
  const calls = await mock(page);
  if (link) await page.goto("/invitations?token=" + token);
  else {
    await page.goto("/workspace/itinerary");
    await page.getByLabel("Thông báo").click();
  }
  await expect(page.getByText("Hà Nội", { exact: true })).toBeVisible();
  await page.getByText(link ? "Chấp nhận từ liên kết" : "Chấp nhận", { exact: true }).click();
  await expect(page).toHaveURL(base + "/itinerary");
  expect(calls).toContain("POST /invitations/" + (link ? "" : "i/") + "accept");
});

test("Từ chối từ menu tài khoản", async ({ page }) => {
  await mock(page);
  await page.goto("/workspace/itinerary");
  await page.getByLabel("Menu tài khoản").click();
  await page.getByRole("link", { name: "Lời mời" }).click();
  await page.getByText("Từ chối").click();
  await expect(page.getByText("Không có lời mời đang chờ.")).toBeVisible();
});

test("Khách chỉ xem lịch trình và được báo khi liên kết hết hiệu lực", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname;
    calls.push(path);
    if (!path.endsWith(token)) return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ json: { title: "Lịch trình Huế", destination: "Huế", coverImageUrl: "",
      startDate: "2027-01-01", endDate: "2027-01-01", days: [{ title: "Ngày đầu", date: "2027-01-01", dayNumber: 1,
        activities: [{ title: "Đại Nội", startTime: "08:00", durationMinutes: 60 }] }] } });
  });
  const rsc = await page.request.get("/s/" + token, { headers: { RSC: "1" } });
  expect(rsc.status()).toBe(200);
  expect(await rsc.text()).not.toContain(token);
  const response = await page.goto("/s/" + token);
  expect(response?.status()).toBe(200);
  expect(await response!.text()).not.toContain(token);
  await expect(page.getByText("Lên kế hoạch chuyến đi riêng của bạn")).toHaveAttribute("href", "/register");
  await expect(page.getByText("Đại Nội")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/@|Ghi chú|Chi tiêu|Ngân sách/);
  await expect(page.getByRole("button", { name: "In / Lưu PDF" })).toBeVisible();
  expect(calls).toEqual(["/api/public/share/" + token]);
  expect((await page.goto("/s/invalid"))?.status()).toBe(404);
  await expect(page.getByText("Không tìm thấy lịch trình")).toBeVisible();
  await expect(page.getByText("Về trang chủ")).toBeVisible();
});

test("Khoản chi báo vượt trần và giữ bản nhập khi xung đột phiên bản", async ({ page }) => {
  await mock(page);
  const members = SEED_DATA.members.slice(0, 2);
  const expense = { ...SEED_DATA.expenses[0], version: 4, amount: 500, description: "Bữa trưa",
    payer_id: members[0].id, participant_ids: members.map(m => m.id) };
  const waiting = { ...expense, id: "pending", amount: 1000, description: "Chờ duyệt", status: "pending" };
  await page.route("**/api" + base, r => r.fulfill({ json: {
    ...SEED_DATA, role: "OWNER", members, expenses: [expense, waiting],
  } }));
  let attempts = 0;
  await page.route("**/api" + base + "/expenses/" + expense.id, r => {
    attempts++;
    expect(r.request().postDataJSON()).toMatchObject({ expectedVersion: 4, amount: 600 });
    expense.version++;
    expense.description = "Bản mới của nhóm";
    return r.fulfill({ status: 409, json: { message: "Dữ liệu đã được thành viên khác cập nhật." } });
  });
  await page.goto(base + "/budget");
  await page.getByLabel("Sửa Bữa trưa").click();
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByRole("spinbutton");
  const save = dialog.getByText("Lưu thay đổi");
  await amount.fill("2147483648");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("2.147.483.647");
  await amount.fill("2147483647");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("kể cả chờ xác nhận");
  expect(attempts).toBe(0);
  await amount.fill("600");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("thành viên khác");
  await expect(amount).toHaveValue("600");
  await dialog.getByRole("button", { name: "Tải lại" }).click();
  await expect(page.getByLabel("Sửa Bản mới của nhóm")).toBeVisible();
  await expect(amount).toHaveValue("600");
  expect(attempts).toBe(1);
});

test("Xác nhận xóa vẫn gửi phiên bản khi mở hộp thoại sau khi dữ liệu làm mới", async ({ page }) => {
  await page.clock.install();
  await mock(page);
  const expense = { ...SEED_DATA.expenses[0], description: "Vé cũ", version: 1 };
  await page.route("**/api" + base, r => r.fulfill({ json: { ...SEED_DATA, expenses: [expense], role: "OWNER" } }));
  await page.route("**/api" + base + "/expenses/" + expense.id, r => {
    expect(r.request().method()).toBe("DELETE");
    expect(r.request().postDataJSON()).toEqual({ expectedVersion: 1 });
    return r.fulfill({ status: 409, json: { message: "Khoản chi đã thay đổi." } });
  });
  await page.goto(base + "/budget");
  await page.getByLabel("Xóa Vé cũ").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Vé cũ");
  expense.version++;
  expense.description = "Vé mới";
  await page.clock.fastForward(16000);
  await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator('[aria-label="Xóa Vé mới"]')).toHaveCount(1);
  await dialog.getByText("Xác nhận xóa").click();
  await expect(dialog.getByRole("alert")).toContainText("Khoản chi đã thay đổi");
  await expect(dialog.getByRole("button", { name: "Tải lại" })).toBeVisible();
  await expect(page.getByText("Đã xóa khoản chi.")).toHaveCount(0);
});

test("Mã yêu cầu khoản chi chỉ dùng lại khi gửi lại cùng nội dung", async ({ page }) => {
  await mock(page);
  const keys: string[] = [];
  const pending: string[][] = [];
  const groups: string[][] = [];
  await page.route("**/api" + base + "/expenses", r => {
    const body = r.request().postDataJSON();
    keys.push(body.requestId);
    pending.push(body.previousRequestIds);
    groups.push(body.participantMemberIds);
    return r.abort("connectionreset");
  });
  await page.goto(base + "/budget");
  const dialog = page.getByRole("dialog");
  const open = async () => {
    await page.getByRole("button", { name: "Thêm khoản chi", exact: true }).click();
    await dialog.getByPlaceholder("Nhập nội dung khoản chi").fill("Phòng");
    await dialog.getByRole("spinbutton").fill("90001");
  };
  const send = async () => {
    const count = keys.length;
    await dialog.getByText("Lưu thay đổi").click();
    await expect.poll(() => keys.length).toBe(count + 1);
    await expect(dialog.getByRole("alert")).toBeVisible();
  };
  await open();
  await send();
  const member = dialog.getByRole("checkbox").first();
  await member.uncheck();
  await member.check();
  await send();
  expect(groups[1]).toEqual([...groups[0]].reverse());
  expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(keys[1]).toBe(keys[0]);
  await dialog.getByRole("spinbutton").fill("90002");
  await send();
  expect(keys[2]).not.toBe(keys[1]);
  await dialog.getByText("Hủy", { exact: true }).click();
  await page.getByRole("button", { name: "Mở lại bản nháp", exact: true }).click();
  await dialog.getByRole("spinbutton").fill("90001");
  await send();
  expect(new Set(keys).size).toBe(3);
  expect(pending).toEqual([[], [], [keys[0]], [keys[0], keys[2]]]);
});

test("Badge ngân sách theo dõi ghi thật, tạm dừng đồng bộ khi lưu và khi lỗi", async ({ page }) => {
  await page.clock.install();
  await mock(page);
  let reads = 0;
  const expense = { ...SEED_DATA.expenses[0], status: "pending", version: 1 };
  await page.route("**/api" + base, r => {
    reads++;
    return r.fulfill({ json: { ...SEED_DATA, role: "EDITOR", expenses: [expense] } });
  });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api" + base + "/expenses/" + expense.id, async r => {
    if (expense.version === 2) return r.fulfill({ status: 409, json: { message: "Khoản chi đã đổi." } });
    await gate;
    expense.status = "paid";
    expense.version++;
    return r.fulfill({ json: { id: expense.id, version: 2 } });
  });
  await page.goto(base + "/budget");
  const badge = page.getByRole("status").filter({ hasText: /Đang lưu|Đã lưu trên máy chủ|Lưu thất bại/ });
  await expect(badge).toHaveText("Đã lưu trên máy chủ");
  await page.getByTitle("Đổi trạng thái xác minh").click();
  await expect(badge).toHaveText("Đang lưu...");
  await page.clock.fastForward(16000);
  expect(reads).toBe(1);
  release();
  await expect(badge).toHaveText("Đã lưu trên máy chủ");
  expect(reads).toBe(2);
  await page.getByTitle("Đổi trạng thái xác minh").click();
  await expect(badge).toHaveText("Lưu thất bại");
  await page.clock.fastForward(31000);
  await expect(badge).toHaveText("Lưu thất bại");
  expect(reads).toBe(2);
});

test("Làm mới nền giữ bản nháp và phiên bản khoản chi lúc mở", async ({ page }) => {
  await page.clock.install();
  await mock(page);
  const expense = { ...SEED_DATA.expenses[0], description: "Vé", amount: 1000, version: 1,
    participant_ids: SEED_DATA.members.filter(m => m.invite_status === "accepted").map(m => m.id) };
  await page.route("**/api" + base, r => r.fulfill({ json: { ...SEED_DATA, role: "OWNER", expenses: [expense] } }));
  await page.route("**/api" + base + "/expenses/" + expense.id, r => {
    expect(r.request().postDataJSON()).toMatchObject({ expectedVersion: 1, description: "Bản nháp" });
    return r.fulfill({ status: 409, json: { message: "Đã có phiên bản mới" } });
  });
  await page.goto(base + "/budget");
  await page.getByLabel("Sửa Vé", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  const field = dialog.getByPlaceholder("Nhập nội dung khoản chi");
  await field.fill("Bản nháp");
  await field.blur();
  expense.description = "Vé do nhóm sửa";
  expense.version++;
  await page.clock.fastForward(16000);
  await expect(page.locator('[aria-label="Sửa Vé do nhóm sửa"]')).toHaveCount(1);
  await expect(field).toHaveValue("Bản nháp");
  await dialog.getByText("Lưu thay đổi").click();
  await expect(dialog.getByRole("alert")).toContainText("Đã có phiên bản mới");
  await expect(field).toHaveValue("Bản nháp");
});

for (const outcome of ["thành công", "xung đột", "mất phản hồi PATCH", "đã xóa"]) {
  test("Sửa sau khi mất phản hồi tạo khoản chi — " + outcome, async ({ page }) => {
    await mock(page);
    const members = SEED_DATA.members.filter(m => m.invite_status === "accepted").slice(0, 2);
    const expenses: typeof SEED_DATA.expenses = [];
    const posts: string[] = [];
    let patches = 0;
    const path = "**/api" + base;
    await page.route(path, r => r.fulfill({ json: { ...SEED_DATA, role: "OWNER", expenses, members, settlements: [] } }));
    await page.route(path + "/expenses", r => {
      expect(r.request().method()).toBe("POST");
      const body = r.request().postDataJSON();
      posts.push(body.requestId);
      if (posts.length === 1) {
        expect(body.amount).toBe(90001);
        expenses.push({ ...SEED_DATA.expenses[0], id: "e", description: body.description, amount: body.amount,
          version: 1, payer_id: body.payerMemberId, participant_ids: body.participantMemberIds });
        return r.abort("connectionreset");
      }
      expect(posts).toHaveLength(2);
      expect(posts[1]).not.toBe(posts[0]);
      expect(body).toMatchObject({ amount: 90002, previousRequestIds: [posts[0]] });
      if (outcome === "xung đột") Object.assign(expenses[0], { amount: 95000, version: 2 });
      const deleted = outcome === "đã xóa";
      if (deleted) expenses.pop();
      return r.fulfill({ status: 409, json: {
        code: "PREVIOUS_REQUEST_COMMITTED", expenseId: deleted ? null : "e",
        expenseVersion: expenses[0]?.version ?? null, deleted,
        message: deleted ? "Khoản chi trước đã bị xóa." : "Đã ghi khoản chi.",
      } });
    });
    await page.route(path + "/expenses/e", r => {
      patches++;
      expect(r.request().method()).toBe("PATCH");
      const body = r.request().postDataJSON();
      expect(body).toMatchObject({ amount: 90002, expectedVersion: 1 });
      if (outcome === "mất phản hồi PATCH" && patches === 1) return r.abort("connectionreset");
      if (expenses[0].version !== body.expectedVersion)
        return r.fulfill({ status: 409, json: { message: "Thành viên khác đã sửa khoản chi." } });
      Object.assign(expenses[0], { amount: body.amount, version: 2 });
      return r.fulfill({ json: { id: "e", version: 2 } });
    });
    await page.goto(base + "/budget");
    const open = page.getByRole("button", { name: "Thêm khoản chi", exact: true });
    await open.click();
    const dialog = page.getByRole("dialog");
    const save = dialog.getByText("Lưu thay đổi");
    const amount = dialog.getByRole("spinbutton");
    await dialog.getByPlaceholder("Nhập nội dung khoản chi").fill("Bữa tối");
    await amount.fill("90001");
    await save.click();
    await expect(dialog.getByRole("alert")).toContainText("phản hồi");
    await dialog.getByText("Hủy", { exact: true }).click();
    await page.getByRole("button", { name: "Mở lại bản nháp", exact: true }).click();
    await expect(amount).toHaveValue("90001");
    await amount.fill("90002");
    await save.click();
    if (outcome === "xung đột" || outcome === "đã xóa") {
      await expect(dialog.getByRole("alert")).toContainText(outcome === "đã xóa" ? "bị xóa" : "đã sửa");
      await expect(dialog.getByRole("button", { name: "Tải lại" })).toBeVisible();
      await expect(amount).toHaveValue("90002");
      expect(expenses.map(e => e.amount)).toEqual(outcome === "đã xóa" ? [] : [95000]);
      expect(patches).toBe(outcome === "đã xóa" ? 0 : 1);
    } else {
      if (outcome === "mất phản hồi PATCH") {
        await expect(dialog.getByRole("alert")).toContainText("phản hồi");
        await save.click();
      }
      await expect(dialog).toHaveCount(0);
      await expect(page.getByLabel("Sửa Bữa tối")).toHaveCount(1);
      await expect(page.getByText("90.002 đ", { exact: true }).first()).toBeVisible();
      expect(expenses).toMatchObject([{ amount: 90002, version: 2 }]);
      expect(patches).toBe(outcome === "thành công" ? 1 : 2);
    }
    expect(posts).toHaveLength(2);
  });
}

test("Chỉ giữ mã chưa rõ kết quả sau lỗi HTTP hoặc phản hồi hỏng", async ({ page }) => {
  await mock(page);
  const keys: string[] = [];
  await page.route("**/api" + base + "/expenses", r => {
    const body = r.request().postDataJSON();
    keys.push(body.requestId);
    expect(body.previousRequestIds).toEqual([]);
    if (keys.length === 1) return r.fulfill({ status: 422, json: { message: "Chưa ghi" } });
    if (keys.length === 2) return r.fulfill({ status: 502, json: { message: "Thử lại" } });
    if (keys.length === 3) return r.fulfill({ status: 200, contentType: "application/json", body: "{" });
    return r.fulfill({ json: { id: "e", version: 1 } });
  });
  await page.goto(base + "/budget");
  await page.getByRole("button", { name: "Thêm khoản chi", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Nhập nội dung khoản chi").fill("Phòng");
  await dialog.getByRole("spinbutton").fill("90001");
  const save = dialog.getByText("Lưu thay đổi");
  for (const message of ["Chưa ghi", "Thử lại", "phản hồi"]) {
    await save.click();
    await expect(dialog.getByRole("alert")).toContainText(message);
  }
  await save.click();
  await expect(dialog).toHaveCount(0);
  expect(keys[1]).not.toBe(keys[0]);
  expect(keys.slice(1)).toEqual([keys[1], keys[1], keys[1]]);
});

const storageKey = "travelplan:pending-expense:u:" + trip;

async function lostCreate(page: Page, committed = true, initialAmount = 90001) {
  await mock(page);
  const members = SEED_DATA.members.filter(m => m.invite_status === "accepted").slice(0, 2);
  const expenses: typeof SEED_DATA.expenses = [];
  const posts: string[] = [];
  const lookups: string[][] = [];
  const path = "**/api" + base;
  await page.route(path, r => r.fulfill({ json: { ...SEED_DATA, role: "OWNER", expenses, members, settlements: [] } }));
  await page.route(path + "/expense-requests?*", r => {
    const ids = new URL(r.request().url()).searchParams.get("ids")!.split(",");
    lookups.push(ids);
    return r.fulfill({ json: ids.map(requestId => {
      const item = requestId === posts[0] ? expenses[0] : undefined;
      return { requestId, status: item ? "CREATED" : "UNKNOWN", expenseId: item?.id ?? null,
        expenseVersion: item?.version ?? null, deleted: false };
    }) });
  });
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null"), storageKey);
  await page.route(path + "/expenses", async r => {
    const body = r.request().postDataJSON();
    posts.push(body.requestId);
    expect(await read()).toMatchObject({ phase: "create", requestId: body.requestId, outcomeUnknown: true });
    const item = { ...SEED_DATA.expenses[0], id: "e", description: body.description, date: body.date,
      version: 1, amount: body.amount, payer_id: body.payerMemberId, participant_ids: body.participantMemberIds,
      category: "Lưu trú" as const, status: "paid" as const };
    if (posts.length === 1) {
      expect(body.amount).toBe(initialAmount);
      if (committed) expenses.push(item);
      return r.abort("connectionreset");
    }
    if (body.amount === initialAmount) {
      expect(body.requestId).toBe(posts[0]);
      expect(body.previousRequestIds).toEqual([]);
      return r.abort("connectionreset");
    }
    expect(body.previousRequestIds).toEqual([posts[0]]);
    expect(body.requestId).not.toBe(posts[0]);
    if (committed) return r.fulfill({ status: 409, json: { code: "PREVIOUS_REQUEST_COMMITTED",
      expenseId: "e", expenseVersion: 1, deleted: false, message: "Đã tạo khoản chi." } });
    expenses.push(item);
    return r.fulfill({ json: { id: item.id, version: 1 } });
  });
  await page.goto(base + "/budget");
  const open = page.getByRole("button", { name: "Thêm khoản chi", exact: true });
  const restore = page.getByRole("button", { name: "Mở lại bản nháp", exact: true });
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByRole("spinbutton");
  const save = dialog.getByText("Lưu thay đổi");
  await open.click();
  await dialog.getByPlaceholder("Nhập nội dung khoản chi").fill("Tiền phòng");
  await amount.fill(String(initialAmount));
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("phản hồi");
  return { expenses, posts, lookups, path, read, open, restore, dialog, amount, save };
}

for (const reload of [false, true]) test("Đối chiếu POST đã ghi sau " + (reload ? "reload" : "đổi tab"), async ({ page }) => {
  const { posts, lookups, read, restore, dialog } = await lostCreate(page);
  if (reload) await page.reload();
  else {
    await dialog.getByText("Hủy", { exact: true }).click();
    const nav = page.getByRole("navigation", { name: "Điều hướng chính" });
    await nav.getByText("Tổng quan").click();
    await expect(page).toHaveURL(base + "/overview");
    await nav.getByText("Ngân sách").click();
  }
  await expect.poll(read).toBeNull();
  await expect(page.getByLabel("Sửa Tiền phòng")).toHaveCount(1);
  await expect(page.getByText("90.001 đ", { exact: true }).first()).toBeVisible();
  await expect(restore).toHaveCount(0);
  expect(lookups).toEqual([[posts[0]]]);
  expect(posts).toHaveLength(1);
});

test("UNKNOWN sau reload, mở lại bản nháp giữ lịch sử cùng và khác nội dung", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const { posts, lookups, expenses, read, restore, amount, save, dialog } = await lostCreate(page, false);
  await page.reload();
  await expect(restore).toBeVisible();
  expect(lookups).toEqual([[posts[0]]]);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await restore.click();
  await expect(amount).toHaveValue("90001");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("phản hồi");
  await amount.fill("90002");
  await save.click();
  await expect(dialog).toHaveCount(0);
  expect(posts).toHaveLength(3);
  expect(posts[0]).toBe(posts[1]);
  expect(expenses.map(e => e.amount)).toEqual([90002]);
  expect(await read()).toBeNull();
});

test("Bản nháp không hiển thị ở chuyến khác, tài khoản khác hoặc với quyền VIEWER", async ({ page }) => {
  const { path, read, restore, open, lookups } = await lostCreate(page, false);
  const original = await read();
  await page.route("**/api/trips/other", r => r.fulfill({ json: {
    ...SEED_DATA, trip: { ...SEED_DATA.trip, id: "other" }, role: "OWNER",
  } }));
  await page.goto("/trips/other/budget");
  await expect(open).toBeVisible();
  await expect(restore).toHaveCount(0);
  await page.route("**/api/auth/me", r => r.fulfill({ json: { user: { ...user, id: "second" } } }));
  await page.goto(base + "/budget");
  await open.click();
  await expect(page.getByRole("spinbutton")).toHaveValue("");
  await page.unroute("**/api/auth/me");
  await page.route(path, r => r.fulfill({ json: { ...SEED_DATA, role: "VIEWER" } }));
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ngân sách chuyến đi");
  await expect(open).toHaveCount(0);
  await expect(restore).toHaveCount(0);
  expect(lookups).toEqual([]);
  expect(await read()).toEqual(original);
});

for (const mode of ["thử lại", "reload", "ghi muộn", "nhóm sửa", "đổi thành 90003", "xóa"]) {
  test("Đối chiếu PATCH mất phản hồi khi " + mode, async ({ page }) => {
    const { expenses, posts, path, read, amount, save, dialog } = await lostCreate(page);
    const versions: number[] = [];
    await page.route(path + "/expenses/e", async r => {
      const body = r.request().postDataJSON();
      versions.push(body.expectedVersion);
      expect(body).toMatchObject({ amount: 90002, expectedVersion: 1 });
      expect(await read()).toMatchObject({ phase: "patch", outcomeUnknown: true,
        patchTarget: { expenseId: "e", expectedVersion: 1 }, draft: { amount: 90002 } });
      if (mode === "ghi muộn" && versions.length === 1) return r.abort("connectionreset");
      Object.assign(expenses[0], { amount: mode === "nhóm sửa" ? 95000 : 90002, version: 2 });
      if (mode === "xóa") expenses.pop();
      if (mode === "ghi muộn") return r.fulfill({ status: 409, json: { message: "Đã đổi phiên bản." } });
      return r.abort("connectionreset");
    });
    await amount.fill("90002");
    await save.click();
    await expect.poll(() => versions.length).toBe(1);
    await expect(dialog.getByRole("alert")).toContainText("phản hồi");
    if (mode === "đổi thành 90003") await amount.fill("90003");
    if (mode === "reload") await page.reload();
    else await save.click();

    if (mode === "nhóm sửa" || mode === "đổi thành 90003" || mode === "xóa") {
      await expect(dialog.getByRole("alert")).toContainText(mode === "xóa" ? "bị xóa" : "đã sửa");
      await expect(dialog.getByRole("button", { name: "Tải lại" })).toBeVisible();
      const wanted = mode === "đổi thành 90003" ? 90003 : 90002;
      await expect(amount).toHaveValue(String(wanted));
      expect(await read()).toMatchObject({ draft: { amount: wanted }, patchTarget: { expectedVersion: 1 } });
      expect(expenses.map(e => e.amount)).toEqual(mode === "xóa" ? [] : [mode === "nhóm sửa" ? 95000 : 90002]);
    } else {
      await expect.poll(read).toBeNull();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByLabel("Sửa Tiền phòng")).toHaveCount(1);
      await expect(page.getByText("90.002 đ", { exact: true }).first()).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: "Đã lưu trên máy chủ" })).toBeVisible();
      expect(expenses).toMatchObject([{ amount: 90002, version: 2 }]);
    }
    expect(versions).toEqual(mode === "ghi muộn" ? [1, 1] : [1]);
    expect(posts).toHaveLength(2);
  });
}

test("Tải lại khi POST còn đang gửi vẫn khôi phục đúng mã yêu cầu", async ({ page }) => {
  await mock(page);
  const path = "**/api" + base;
  let requestId = "";
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  await page.route(path + "/expenses", async r => {
    requestId = r.request().postDataJSON().requestId;
    await wait;
    await r.abort("connectionreset");
  });
  await page.route(path + "/expense-requests?*", r => {
    expect(new URL(r.request().url()).searchParams.get("ids")).toBe(requestId);
    return r.fulfill({ json: [{ requestId, status: "UNKNOWN", expenseId: null, expenseVersion: null, deleted: false }] });
  });
  await page.goto(base + "/budget");
  await page.getByRole("button", { name: "Thêm khoản chi", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByPlaceholder("Nhập nội dung khoản chi").fill("Phòng");
  await dialog.getByRole("spinbutton").fill("90001");
  await dialog.getByText("Lưu thay đổi").click();
  try {
    await expect.poll(() => requestId).toBeTruthy();
    await expect(dialog.getByText("Lưu thay đổi")).toBeDisabled();
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)!), storageKey)).toMatchObject({
      requestId, outcomeUnknown: true, draft: { amount: 90001 },
    });
    await page.reload();
    await page.getByRole("button", { name: "Mở lại bản nháp", exact: true }).click();
    await expect(dialog.getByRole("spinbutton")).toHaveValue("90001");
  } finally { release(); }
});

test("Giữ sửa đổi chưa gửi sau PATCH qua reload, chỉ bỏ khi xác nhận", async ({ page }) => {
  const { path, read, amount, save, restore, dialog, expenses, posts } = await lostCreate(page);
  let attempts = 0;
  await page.route(path + "/expenses/e", r => {
    attempts++;
    Object.assign(expenses[0], { version: 2, amount: 90002 });
    return r.abort("connectionreset");
  });
  await amount.fill("90002");
  await save.click();
  await expect.poll(() => attempts).toBe(1);
  await expect(dialog.getByRole("alert")).toContainText("phản hồi");
  await amount.fill("90003");
  expect(await read()).toMatchObject({ draft: { amount: 90003 }, canonicalKey: expect.stringContaining('"amount":90002') });
  await page.reload();
  await restore.click();
  await expect(amount).toHaveValue("90003");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("đã sửa");
  const discard = dialog.getByRole("button", { name: "Bỏ bản nháp" });
  page.once("dialog", prompt => prompt.dismiss());
  await discard.click();
  await expect(amount).toHaveValue("90003");
  page.once("dialog", prompt => prompt.accept());
  await discard.click();
  await expect(dialog).toHaveCount(0);
  expect(await read()).toBeNull();
  expect(attempts).toBe(1);
  expect(posts).toHaveLength(2);
  expect(expenses).toMatchObject([{ version: 2, amount: 90002 }]);
});

test("POST mới bị từ chối không xóa mã cũ, nhận lại đích PATCH sau reload", async ({ page }) => {
  const { path, read, amount, save, restore, dialog, posts } = await lostCreate(page);
  await page.route(path + "/expenses", r => r.fulfill({ status: 400, json: { message: "Dữ liệu không hợp lệ." } }));
  await amount.fill("90002");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("không hợp lệ");
  expect(await read()).toMatchObject({ requestId: null, previousRequestIds: [posts[0]] });
  await page.reload();
  await restore.click();
  await expect(amount).toHaveValue("90002");
  expect(await read()).toMatchObject({ phase: "patch", patchTarget: { expenseId: "e", expectedVersion: 1 } });
});

test("Hết phiên khi gửi vẫn giữ mã yêu cầu qua lần mở lại", async ({ page }) => {
  const { path, read, save, restore, dialog, posts } = await lostCreate(page, false);
  await page.route(path + "/expenses", r => r.fulfill({ status: 401, json: { message: "Vui lòng đăng nhập lại." } }));
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("đăng nhập lại");
  await page.reload();
  await expect(restore).toBeVisible();
  expect(await read()).toMatchObject({ requestId: posts[0], outcomeUnknown: true });
});

for (const mode of ["giữ nguyên", "đã xóa", "đã sửa"]) {
  test("Giữ 120.000 đ chưa gửi sau reload khi khoản 100.000 đ " + mode, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    const { expenses, posts, path, read, restore, amount, save, dialog } = await lostCreate(page, true, 100000);
    await amount.fill("120000");
    expect(await read()).toMatchObject({ canonicalKey: expect.stringContaining('"amount":100000'), draft: { amount: 120000 } });
    const patches: number[] = [];
    await page.route(path + "/expenses/e", r => {
      const body = r.request().postDataJSON();
      patches.push(body.expectedVersion);
      expect(r.request().method()).toBe("PATCH");
      expect(body).toMatchObject({ amount: 120000, expectedVersion: 1 });
      Object.assign(expenses[0], { amount: body.amount, version: 2 });
      return r.fulfill({ json: { id: "e", version: 2 } });
    });
    if (mode === "đã xóa") {
      expenses.pop();
      await page.route(path + "/expense-requests?*", r => r.fulfill({ json: [{
        requestId: posts[0], status: "CREATED", expenseId: null, expenseVersion: null, deleted: true,
      }] }));
    } else if (mode === "đã sửa") Object.assign(expenses[0], { amount: 110000, version: 2 });
    await page.reload();
    await expect(restore).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
    expect(patches).toEqual([]);
    expect((await read()).draft.amount).toBe(120000);
    if (mode === "giữ nguyên") {
      expect(expenses).toMatchObject([{ amount: 100000, version: 1 }]);
      await expect(page.getByText("100.000 đ", { exact: true }).first()).toBeVisible();
    }
    if (mode === "đã xóa") {
      expect(await read()).toMatchObject({ requestId: null, sourceDeleted: true });
      await page.reload();
      await expect(restore).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    }
    await restore.click();
    await expect(amount).toHaveValue("120000");
    if (mode === "đã xóa") {
      await expect(dialog).toContainText("đã bị xóa");
      page.once("dialog", prompt => prompt.dismiss());
      await save.click();
      await expect(amount).toHaveValue("120000");
      expect(expenses).toEqual([]);
    } else {
      expect((await read()).patchTarget).toEqual({ expenseId: "e", expectedVersion: 1 });
      await save.click();
      if (mode === "đã sửa") {
        await expect(dialog.getByRole("button", { name: "Tải lại" })).toBeVisible();
        await expect(amount).toHaveValue("120000");
        expect(expenses).toMatchObject([{ amount: 110000, version: 2 }]);
      } else {
        await expect(dialog).toHaveCount(0);
        expect(await read()).toBeNull();
        expect(expenses).toMatchObject([{ amount: 120000, version: 2 }]);
      }
    }
    expect(posts).toHaveLength(1);
    expect(patches).toEqual(mode === "giữ nguyên" ? [1] : []);
  });
}

for (const mode of ["mất phản hồi", "IDEMPOTENCY_CONFLICT", "SETTLEMENT_DELETED", "hủy"]) {
  test("Thử lại thanh toán khi " + mode, async ({ page }) => {
    await mock(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    const members = SEED_DATA.members.slice(0, 2);
    const [to, from] = members;
    const expense = { ...SEED_DATA.expenses[0], amount: 120000, status: "paid", payer_id: to.id, participant_ids: [from.id, to.id] };
    const settlements: typeof SEED_DATA.settlements = [];
    const keys: string[] = [];
    await page.route("**/api" + base, r => r.fulfill({ json: {
      ...SEED_DATA, role: "OWNER", members, expenses: [expense], settlements,
    } }));
    await page.route("**/api" + base + "/settlements", r => {
      const body = r.request().postDataJSON();
      expect(body).toMatchObject({ amount: 60000, requestId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
      keys.push(body.requestId);
      if (keys.length === 1 && mode === "hủy") return r.abort("connectionreset");
      if (keys.length === 1 && mode !== "mất phản hồi")
        return r.fulfill({ status: 409, json: { code: mode, message: "Xung đột" } });
      if (!settlements.some(item => item.id === body.requestId)) settlements.push({
        id: body.requestId, trip_id: trip, from_member_id: from.id, to_member_id: to.id, amount: 60000, settled_at: "2027-01-01",
      });
      if (mode === "mất phản hồi") {
        if (keys.length === 1) return r.abort("connectionreset");
        if (keys.length === 2) return r.fulfill({ status: 502, json: { message: "Lỗi máy chủ" } });
        if (keys.length === 3) return r.fulfill({ body: "{" });
      }
      return r.fulfill({ json: { id: body.requestId } });
    });
    await page.goto(base + "/budget");
    const pay = page.getByRole("button", { name: "Đánh dấu đã trả" });
    await pay.click();
    const badge = page.locator("main").getByRole("status");
    await expect(badge).toHaveText("Lưu thất bại");
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
    const retry = page.getByRole("button", { name: "Thử lại thanh toán" });
    if (mode === "mất phản hồi") {
      await expect(pay).toBeDisabled();
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      for (let n = 2; n <= 4; n++) {
        await retry.click();
        await expect.poll(() => keys.length).toBe(n);
      }
      expect(new Set(keys).size).toBe(1);
    } else {
      if (mode === "hủy") {
        page.once("dialog", prompt => prompt.accept());
        await page.getByRole("button", { name: "Dừng thử lại" }).click();
      } else {
        await expect(page.getByRole("main").getByRole("alert")).toContainText(mode === "SETTLEMENT_DELETED" ? "hoàn tác" : "giao dịch khác");
        await expect(retry).toHaveCount(0);
      }
      await pay.click();
      await expect.poll(() => keys.length).toBe(2);
      expect(keys[1]).not.toBe(keys[0]);
    }
    await expect(badge).toHaveText("Đã lưu trên máy chủ");
    await expect(page.getByText("Không có khoản nào cần chuyển.")).toBeVisible();
    expect(settlements).toHaveLength(1);
  });
}

test("Phục hồi POST khoản chi giữ mã cũ và chỉ gửi lại khi xác nhận", async ({ page }) => {
  const { path, read, save, posts, dialog } = await lostCreate(page, false);
  const sent: { requestId: string; previousRequestIds: string[] }[] = [];
  let rotations = 0;
  await page.route("**/api/auth/refresh", r => {
    rotations++;
    return r.fulfill({ json: { ok: true } });
  });
  await page.route(path + "/expenses", r => {
    sent.push(r.request().postDataJSON());
    return sent.length === 1 ? r.fulfill({ status: 401, json: {} }) : r.fulfill({ json: { id: "e", version: 1 } });
  });
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("xác nhận gửi lại");
  expect(rotations).toBe(1);
  expect(sent).toHaveLength(1);
  expect(await read()).toMatchObject({ requestId: posts[0], previousRequestIds: [], outcomeUnknown: true });
  await save.click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(sent[0].requestId).toBe(posts[0]);
});

test("Phục hồi bị từ chối 401 chuyển sang đăng nhập và giữ nháp khoản chi", async ({ page }) => {
  const { path, read, save, posts } = await lostCreate(page, false);
  const draft = await read();
  let rotations = 0;
  await page.route(path + "/expenses", r => r.fulfill({ status: 401, json: {} }));
  await page.route("**/api/auth/me", r => r.fulfill({ json: { user: null } }));
  await page.route("**/api/auth/refresh", async r => {
    rotations++;
    await page.context().clearCookies();
    return r.fulfill({ status: 401, json: {} });
  });
  await save.click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(page.getByText("Ngân sách chuyến đi")).toHaveCount(0);
  await expect(page.getByLabel("Menu tài khoản")).toHaveCount(0);
  expect(rotations).toBe(1);
  expect(await read()).toMatchObject({ requestId: posts[0], draft: draft.draft });
});

for (const method of ["POST", "PATCH", "DELETE"]) test("PRF giữ hộp thoại khi lưu " + method, async ({ page }) => {
  await mock(page);
  await page.goto(base + "/budget");
  const dialog = page.getByRole("dialog");
  const field = dialog.getByPlaceholder("Nhập nội dung khoản chi");
  const save = dialog.getByText("Lưu thay đổi");
  await page.getByRole("button", { name: "Thêm khoản chi", exact: true }).click();
  await field.fill("Phòng");
  await dialog.getByRole("spinbutton").fill("90001");
  if (method !== "POST") {
    await save.click();
    await page.getByLabel((method === "PATCH" ? "Sửa" : "Xóa") + " Phòng").click();
  }
  if (method !== "DELETE") await field.fill("Bản nháp");
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const url = "**/api" + base + "/expenses" + (method === "POST" ? "" : "/e");
  await page.route(url, async route => { await gate; await route.abort(); });
  const started = page.waitForRequest(r => r.method() === method && r.url().includes("/expenses"));
  const submit = method === "DELETE" ? dialog.getByText("Xác nhận xóa") : save;
  await submit.click();
  await started;
  try {
    await expect(dialog.getByRole("status").filter({ hasText: "Đang lưu" })).toBeVisible();
    await expect(page.getByText("Đã lưu trên máy chủ")).toHaveCount(0);
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press("Escape");
      await expect(dialog).toBeVisible();
    }
    for (const name of ["Đóng", "Hủy"]) {
      const button = dialog.getByRole("button", { name, exact: true });
      await expect(button).toBeDisabled();
      await button.click({ force: true });
      await expect(dialog).toBeVisible();
    }
  } finally { release(); }
  await expect(dialog.getByRole("alert")).toContainText(/phản hồi|kết nối/i);
  await expect(submit).toBeEnabled();
  if (method !== "DELETE") await expect(field).toHaveValue("Bản nháp");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("PRF cảnh báo giới hạn ngay trong form và đóng khi rảnh", async ({ page }) => {
  await mock(page);
  await page.goto(base + "/budget");
  const dialog = page.getByRole("dialog");
  const open = page.getByRole("button", { name: "Thêm khoản chi", exact: true });
  for (const name of ["Hủy", "Đóng"]) {
    await open.click();
    await dialog.getByPlaceholder("Nhập nội dung khoản chi").fill("a".repeat(501));
    await dialog.getByRole("spinbutton").fill("100");
    await dialog.getByText("Lưu thay đổi").click();
    await expect(dialog.getByText("Mô tả tối đa 500 ký tự.")).toBeVisible();
    for (const [width, height] of [[1280,720], [768,1024], [390,844]]) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 1280) expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(720);
    }
    await dialog.getByRole("button", { name, exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
});
