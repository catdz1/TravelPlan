import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { api, credentials, db, setup, test, verification } from "./fixture";

test("4. Mất phản hồi sau commit khoản chi và thanh toán một phần", async ({ page, newPage }) => {
  const { id, path, payer, join } = await setup(page);
  const editor = await newPage();
  const debtor = await join(editor, "EDITOR");
  const expenses = () => db.expense.findMany({ where: { tripId: id } });
  const receipts = () => db.settlementRecord.findMany({ where: { tripId: id } });
  await page.goto("/" + path + "/budget");
  await page.getByRole("button", { name: "Thêm khoản chi", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const amount = dialog.getByRole("spinbutton");
  const save = dialog.getByText("Lưu thay đổi");
  await dialog.getByPlaceholder("Nhập nội dung khoản chi").fill("Phòng");
  await amount.fill("100000");
  const endpoint = "**/api/" + path;
  await page.route(endpoint + "/expenses", async route => {
    const result = await route.fetch();
    expect(result.status()).toBe(200);
    expect(await expenses()).toMatchObject([{ amount: 100000, version: 1 }]);
    await route.abort("connectionreset");
  }, { times: 1 });
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("phản hồi");
  await amount.fill("120000");
  await page.reload();
  await page.getByRole("button", { name: "Mở lại bản nháp" }).click();
  await expect(amount).toHaveValue("120000");
  const initial = await expenses();
  expect(initial).toMatchObject([{ amount: 100000, version: 1 }]);
  const patch = page.waitForResponse(r => r.url().endsWith("/expenses/" + initial[0].id) && r.request().method() === "PATCH");
  await save.click();
  const response = await patch;
  expect(response.status()).toBe(200);
  expect(response.request().postDataJSON()).toMatchObject({ expectedVersion: 1, amount: 120000 });
  await expect(dialog).toHaveCount(0);
  const finalExpense = [{ id: initial[0].id, amount: 120000, version: 2 }];
  expect(await expenses()).toMatchObject(finalExpense);
  await expect(page.getByText(/Còn thiếu 60.000 đ/)).toBeVisible();

  // UI chỉ trả theo gợi ý. B tạm ứng 40.000 cho A, rồi xóa khoản đó khi lệnh trả 20.000 đang trên đường.
  const extra = await api(editor, path + "/expenses", {
    date: "2028-03-01", category: "FOOD", status: "PAID", description: "Ứng hộ",
    payerMemberId: debtor, participantMemberIds: [payer], amount: 40000, requestId: randomUUID(),
  });
  await page.reload();
  await expect(page.getByText(/Còn thiếu 20.000 đ/)).toBeVisible();
  const sent: string[] = [];
  page.on("request", req => {
    if (req.method() === "POST" && req.url().endsWith("/settlements")) sent.push(req.postDataJSON().requestId);
  });
  await page.route(endpoint + "/settlements", async route => {
    expect(route.request().postDataJSON()).toMatchObject({ amount: 20000, fromMemberId: debtor, toMemberId: payer });
    await api(editor, path + "/expenses/" + extra.id, { expectedVersion: 1 }, "DELETE");
    expect(await expenses()).toMatchObject(finalExpense);
    const result = await route.fetch();
    expect(result.status()).toBe(200);
    expect(await receipts()).toMatchObject([{ amount: 20000 }]);
    await route.abort("connectionreset");
  }, { times: 1 });
  await page.getByText("Đánh dấu đã trả").click();
  const retry = page.getByRole("button", { name: "Thử lại thanh toán" });
  await expect(retry).toBeVisible();
  const [receipt] = await receipts();
  await retry.click();
  await expect(page.getByText(/Còn thiếu 40.000 đ/)).toBeVisible();
  expect(sent).toEqual([expect.any(String), sent[0]]);
  expect(await receipts()).toEqual([receipt]);
  expect(await db.settlementRequest.findMany({ where: { tripId: id } })).toMatchObject([
    { requestId: sent[0], settlementId: receipt.id },
  ]);
});

test("5. Khách chỉ xem lịch trình công khai, đường dẫn cũ hết hiệu lực sau thu hồi", async ({ page, newPage }) => {
  const { path, id, owner, payer } = await setup(page);
  const memberPage = await newPage();
  const member = credentials();
  const { user } = await api(memberPage, "auth/register", { ...member, confirmPassword: member.password });
  const { token } = await verification(member.email);
  await api(memberPage, "auth/verify-email", { token });
  const invite = await api(page, path + "/invitations", { email: member.email, role: "EDITOR" });
  await api(memberPage, "invitations/" + invite.id + "/accept", {});
  const debtor = await db.tripMember.findUniqueOrThrow({ where: { tripId_userId: { tripId: id, userId: user.id } } });
  const trip = await db.trip.findUniqueOrThrow({ where: { id }, include: { days: { orderBy: { dayNumber: "asc" } } } });
  const privateNote = "Nội bộ " + randomUUID();
  const description = "Chi riêng " + randomUUID();
  const activity = { title: "Tham quan Đại Nội", startTime: "09:00", durationMinutes: 60 };
  await api(page, path + "/activities", { ...activity, dayId: trip.days[0].id, requestId: randomUUID(),
    category: "SIGHTSEEING", note: privateNote, cost: 98765 });
  await api(page, path + "/notes", { content: privateNote, requestId: randomUUID() });
  await api(page, path + "/expenses", { description, date: "2028-03-01", category: "FOOD",
    amount: 98765, payerMemberId: payer, participantMemberIds: [debtor.id], requestId: randomUUID() });
  const receipt = await api(memberPage, path + "/settlements", {
    fromMemberId: debtor.id, toMemberId: payer, amount: 12345, requestId: randomUUID(),
  });
  await page.goto("/" + path + "/share");
  await page.getByLabel("Công khai", { exact: true }).click();
  const link = page.getByLabel("Liên kết chuyến đi");
  await expect(link).toHaveValue(/\/s\/[a-f0-9]{64}$/);
  const href = await link.inputValue();
  const endpoint = "public/share/" + new URL(href).pathname.split("/")[2];
  const guest = await newPage();
  expect(await guest.context().cookies()).toEqual([]);
  await guest.goto(href);
  await expect(guest.getByText(activity.title)).toBeVisible();
  const json = await api(guest, endpoint, undefined, "GET");
  expect(json).toEqual({
    title: trip.title, destination: trip.destination, coverImageUrl: trip.coverImageUrl,
    startDate: "2028-03-01", endDate: "2028-03-02",
    days: trip.days.map((d, i) => ({ title: d.title, dayNumber: d.dayNumber, date: d.date.toISOString().slice(0, 10),
      activities: i === 0 ? [activity] : [] })),
  });
  const body = guest.locator("body");
  for (const value of [owner.email, owner.name, owner.id, member.email, member.name, payer, receipt.id,
    description, privateNote, "98.765", "12.345"]) {
    await expect(body).not.toContainText(value);
  }
  await page.getByLabel("Riêng tư", { exact: true }).click();
  await expect(link).toHaveCount(0);
  expect(await db.trip.findUnique({ where: { id } })).toMatchObject({ shareToken: null, shareAccess: "PRIVATE" });
  await guest.reload();
  await expect(guest.getByText("Không tìm thấy lịch trình")).toBeVisible();
  const error = await api(guest, endpoint, undefined, "GET", 404);
  expect(error).toEqual({ message: expect.any(String) });
  for (const value of [trip.title, activity.title, privateNote, owner.email, description]) {
    expect(JSON.stringify(error)).not.toContain(value);
    await expect(body).not.toContainText(value);
  }
});
