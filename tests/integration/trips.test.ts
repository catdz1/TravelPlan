import { MAX_TRIP_TOTAL_AMOUNT } from "@/lib/validation/collab";
import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { exportIcs } from "@/lib/export-ics";
import { splitCost } from "@/lib/split-cost";
import { budgetKpi } from "@/lib/selectors";
import { addActivity } from "@/lib/validation/trip";
import { createHashKey } from "@/server/services/create-request";
import { account, createCatalog, createPlace, createTrip, db, request, setup } from "./fixture";

test("P0 1. Tạo chuyến, ngày, chủ chuyến và chuyến truy cập gần nhất", async () => {
  const { tripId, days, owner } = await setup();
  const trip = await db.trip.findUniqueOrThrow({ where: { id: tripId }, include: { members: true } });
  expect(trip.title).toBe("Hành trình Huế");
  expect(trip.members).toMatchObject([{ role: "OWNER", userId: owner.id }]);
  expect(days.map(d => [d.dayNumber, d.date.toISOString().slice(0, 10)])).toEqual([
    [1, "2027-01-01"], [2, "2027-01-02"], [3, "2027-01-03"],
  ]);
  expect((await db.user.findUniqueOrThrow({ where: { id: owner.id } })).lastTripId).toBe(tripId);
});

test("PATCH từng trường giữ ngân sách đã đổi và từ chối cặp ngày ngược sau hợp nhất", async () => {
  const { owner, tripId, detail } = await setup();
  const params = { tripId };
  await request(owner, "trip", "PATCH", params, { totalBudget: 4500000 });
  await request(owner, "trip", "PATCH", params, { title: "Tên từ form mở trước" });
  await request(owner, "trip", "PATCH", params, { startDate: "2027-01-02" });
  const before = await detail();
  expect(before.trip).toMatchObject({ total_budget: 4500000, title: "Tên từ form mở trước" });
  await request(owner, "trip", "PATCH", params, { endDate: "2027-01-01" }, 400);
  expect(await detail()).toEqual(before);
});

test("Ghi chú và checklist giữ idempotency theo người, chuyến và nội dung đã chuẩn hóa", async () => {
  const { owner, tripId, detail, join } = await setup();
  const { actor } = await join("Biên tập");
  for (const [kind, field, param] of [["notes", "content", "noteId"], ["checklist", "label", "itemId"]] as const) {
    const requestId = randomUUID();
    const send = (value: string, status = 200) =>
      request<{ id: string; code?: string }>(owner, kind, "POST", { tripId }, { requestId, [field]: value }, status);
    const [a, b] = await Promise.all([send("A "), send("A")]);
    expect(a).toEqual(b);
    expect(a).toMatchObject({ [field]: "A", version: 1 });
    expect(await send("B", 409)).toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    const other = await request(actor, kind, "POST", { tripId }, { requestId, [field]: "B" });
    expect(other.id).not.toBe(a.id);
    expect((await detail())[kind]).toHaveLength(2);
    await request(owner, kind, "DELETE", { tripId, [param]: a.id }, { expectedVersion: 1 });
    expect(await send("A", 409)).toMatchObject({ code: "PACKING_DELETED" });
    expect((await detail())[kind]).toHaveLength(1);
  }
});

test("Hash Activity mới giữ khoảng trắng và vẫn đọc sổ hash cũ", async () => {
  const { owner, tripId, days } = await setup();
  const requestId = randomUUID();
  const body = { title: "Đi biển", note: "A ", requestId, dayId: days[0].id,
    startTime: "09:00", durationMinutes: 45, category: "SIGHTSEEING" };
  const add = (note: string, status = 200) =>
    request(owner, "activities", "POST", { tripId }, { ...body, note }, status);
  const first = await add("A ");
  expect(await add("A ")).toEqual(first);
  expect(await add("A", 409)).toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
  const legacy = addActivity.parse({ ...body, note: body.note.trim() });
  await db.activityRequest.update({
    where: { userId_tripId_requestId: { userId: owner.id, tripId, requestId } },
    data: { payloadHash: createHashKey({ ...legacy, tripId, operation: "SINGLE" }) },
  });
  expect(await add("A ")).toEqual(first);
});

test("P0 2. Người ứng ngoài nhóm không chịu phần dư", async () => {
  const { owner, payer, join, expense, detail, tripId } = await setup();
  const ids = [];
  for (const name of ["B", "C", "D"]) ids.push((await join(name)).member.id);
  ids.sort();
  for (const amount of [100001, 100000]) {
    const { id } = await expense(amount, [...ids].reverse());
    const state = await detail();
    const { balances } = splitCost(state.members, state.expenses);
    expect(balances.find(b => b.memberId === payer.id)).toMatchObject({ owed: 0, balance: amount });
    expect(ids.map(id => balances.find(b => b.memberId === id)?.owed))
      .toEqual([33334, amount === 100001 ? 33334 : 33333, 33333]);
    expect(balances.reduce((sum, b) => sum + b.balance, 0)).toBe(0);
    await request(owner, "expenses", "DELETE", { tripId, expenseId: id }, { expectedVersion: 1 });
  }
});

test("P0 3. Chờ xác nhận, trả từng phần, tất toán, hoàn tác theo ID và chặn trả dư", async () => {
  const { owner, tripId, payer, join, detail, expense } = await setup();
  const { member } = await join("B");
  const bill = await expense(120000, [payer.id, member.id], "PENDING");
  const pay = (amount: number, status = 200) => request(owner, "settlements", "POST", { tripId },
    { requestId: randomUUID(), fromMemberId: member.id, toMemberId: payer.id, amount }, status);
  async function check(due: number, receipts: string[], spent = 120000) {
    const state = await detail();
    expect(budgetKpi(state).totalSpent).toBe(spent);
    expect(state.settlements.map(s => s.id).sort()).toEqual([...receipts].sort());
    const { balances } = splitCost(state.members, state.expenses, state.settlements, tripId);
    expect(balances.find(b => b.memberId === payer.id)?.balance).toBe(due);
    expect(balances.find(b => b.memberId === member.id)?.balance).toBe(-due || 0);
  }
  await pay(60000, 409);
  await check(0, [], 0);
  await request(owner, "expenses", "PATCH", { tripId, expenseId: bill.id }, { status: "PAID", expectedVersion: 1 });
  await check(60000, []);
  const first = await pay(40000);
  await check(20000, [first.id]);
  const second = await pay(20000);
  await check(0, [first.id, second.id]);
  await request(owner, "settlements", "DELETE", { tripId, settlementId: first.id });
  await pay(40001, 409);
  await check(40000, [second.id]);
});

test("P1 4. Hai người thêm đồng thời và gửi lặp cùng requestId", async () => {
  const { join, days, add, detail } = await setup();
  const { actor } = await join("Biên tập");
  const rows = () => db.activity.findMany({ where: { dayId: days[0].id }, orderBy: { orderIndex: "asc" } });
  await Promise.all([add("Chủ chuyến"), add("Biên tập", {}, actor)]);
  expect((await detail()).days[0].version).toBe(3);
  const pair = await rows();
  expect(pair.map(a => a.title).sort()).toEqual(["Biên tập", "Chủ chuyến"]);
  expect(pair.map(a => a.orderIndex)).toEqual([1, 2]);
  const requestId = randomUUID();
  const [a, b] = await Promise.all([add("Chỉ một", { requestId }), add("Chỉ một", { requestId })]);
  expect(a.id).toBe(b.id);
  expect((await detail()).days[0].version).toBe(4);
  expect((await rows()).map(a => a.orderIndex)).toEqual([1, 2, 3]);
});

test("P1 5. Chèn đầu, giữa, cuối và từ chối đích đã xóa, sai ngày hoặc sai chuyến", async () => {
  const { owner, tripId, days, add } = await setup();
  const placeId = await createPlace();
  const end = await add("Cuối", { placeId });
  const first = await add("Đầu", { placeId, beforeActivityId: end.id });
  const middle = await add("Giữa", { placeId, beforeActivityId: end.id });
  const rows = () => db.activity.findMany({ where: { day: { tripId } }, orderBy: [{ dayId: "asc" }, { orderIndex: "asc" }] });
  expect((await rows()).map(a => [a.id, a.orderIndex, a.placeId])).toEqual([
    [first.id, 1, placeId], [middle.id, 2, placeId], [end.id, 3, placeId],
  ]);
  await request(owner, "activities", "DELETE", { tripId, activityId: middle.id }, { expectedVersion: 1 });
  const otherDay = await add("Ngày sau", { dayId: days[1].id });
  const otherTrip = await createTrip(owner);
  const day = await db.tripDay.findFirstOrThrow({ where: { tripId: otherTrip } });
  const foreign = await request(owner, "activities", "POST", { tripId: otherTrip }, {
    requestId: randomUUID(), title: "Chuyến khác", dayId: day.id, category: "FOOD", startTime: "12:00", durationMinutes: 30,
  });
  const before = await rows();
  for (const target of [middle, otherDay, foreign]) {
    await add("Không được lưu", { placeId, beforeActivityId: target.id }, owner, 409);
    expect(await rows()).toEqual(before);
  }
});

test("P1 6. Không cắt ngày cuối khi vẫn còn hoạt động", async () => {
  const { owner, tripId, days, add, detail } = await setup();
  const item = await add("Ra sân bay", { dayId: days[2].id });
  const result = await request<{ message: string }>(owner, "trip", "PATCH", { tripId }, { endDate: "2027-01-02" }, 400);
  expect(result.message).toContain("Ngày bị cắt còn hoạt động");
  const state = await detail();
  expect(state.trip.end_date).toBe("2027-01-03");
  expect(state.days.map(d => d.id)).toEqual(days.map(d => d.id));
  expect(state.activities).toMatchObject([{ id: item.id, day_id: days[2].id }]);
});

test("P1 7. Chỉ đúng người nhận được chấp nhận lời mời một lần", async () => {
  const { owner, tripId, detail } = await setup();
  const guest = await account("Khách");
  await createTrip(guest);
  // Không đưa liên kết mời thử nghiệm vào log CI.
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const invite = await request(owner, "invites", "POST", { tripId }, { email: guest.email, role: "EDITOR" });
  log.mockRestore();
  const params = { invitationId: invite.id };
  await request(owner, "accept", "POST", params, {}, 403);
  expect((await detail()).members).toHaveLength(1);
  await request(guest, "accept", "POST", params, {});
  await request(guest, "accept", "POST", params, {}, 409);
  expect((await detail()).members).toHaveLength(2);
  expect(await db.tripMember.findUnique({ where: { tripId_userId: { tripId, userId: guest.id } } }))
    .toMatchObject({ role: "EDITOR" });
  expect((await db.user.findUniqueOrThrow({ where: { id: guest.id } })).lastTripId).toBe(tripId);
});

test("P2 8. Xuất ICS đúng giờ, tiêu đề và ký tự đặc biệt", async () => {
  const { add, detail } = await setup();
  const activity = await add("Ngày 1, Huế; Việt Nam", { note: "A\\B\nC", startTime: "23:30" });
  const state = await detail();
  const ics = exportIcs(state.days, state.activities);
  expect(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(true);
  expect(ics.endsWith("END:VEVENT\r\nEND:VCALENDAR\r\n")).toBe(true);
  // UID dài được gấp dòng ở octet 75 theo RFC 5545.
  expect(ics.replace(/\r\n[ \t]/g, "")).toContain("BEGIN:VEVENT\r\nUID:" + activity.id + "@travelplan.vn");
  expect(ics).toContain("DTSTART:20270101T233000\r\nDTEND:20270102T001500");
  expect(ics).toContain("SUMMARY:Ngày 1\\, Huế\\; Việt Nam\r\nDESCRIPTION:A\\\\B\\nC\r\n");
  expect(ics).not.toContain("Ngày 1 Ngày 1");
});

test("Activity chỉ cho phép người đầu tiên ghi cùng phiên bản", async () => {
  const { owner, tripId, join, add, detail } = await setup();
  const { actor } = await join("Biên tập");
  const created = await add("Đi bộ");
  const params = { tripId, activityId: created.id };
  const [a, b] = await Promise.all([detail(), request<Awaited<ReturnType<typeof detail>>>(actor, "trip", "GET", { tripId })]);
  for (const item of [created, a.activities[0], b.activities[0]]) expect(item).toMatchObject({ version: 1 });
  await request(actor, "activities", "PATCH", params, { title: "Thiếu phiên bản" }, 400);
  const saved = await request(owner, "activities", "PATCH", params, { expectedVersion: a.activities[0].version, title: "Đi xe" });
  expect(saved).toMatchObject({ version: 2, title: "Đi xe" });
  await request(actor, "activities", "PATCH", params, { expectedVersion: b.activities[0].version, title: "Ghi đè" }, 409);
  expect((await detail()).activities).toMatchObject([{ title: "Đi xe", version: 2 }]);
  await request(actor, "activities", "DELETE", params, undefined, 400);
  await request(actor, "activities", "DELETE", params, { expectedVersion: 1 }, 409);
  expect((await detail()).activities).toMatchObject([{ title: "Đi xe", version: 2 }]);
  expect((await detail()).days[0].version).toBe(2);
  expect(await request(owner, "activities", "DELETE", params, { expectedVersion: 2 })).toMatchObject({ dayVersion: 3 });
  expect((await detail()).activities).toHaveLength(0);
  await request(actor, "activities", "PATCH", params, { expectedVersion: 2, title: "Đã xóa" }, 409);
});

test("Expense chặn sửa trạng thái và nhóm chia trên bản cũ", async () => {
  const { owner, tripId, join, payer, expense, detail } = await setup();
  const { actor, member } = await join("Biên tập");
  const created = await expense(120000, [payer.id], "PENDING");
  const params = { tripId, expenseId: created.id };
  const [a, b] = await Promise.all([detail(), request<Awaited<ReturnType<typeof detail>>>(actor, "trip", "GET", { tripId })]);
  for (const item of [created, a.expenses[0], b.expenses[0]]) expect(item).toMatchObject({ version: 1 });
  await request(actor, "expenses", "PATCH", params, { status: "PAID" }, 400);
  expect(await request(owner, "expenses", "PATCH", params, { expectedVersion: a.expenses[0].version, status: "PAID" }))
    .toMatchObject({ version: 2 });
  await request(actor, "expenses", "PATCH", params, {
    expectedVersion: b.expenses[0].version, amount: 1, status: "PENDING", participantMemberIds: [member.id],
  }, 409);
  expect((await detail()).expenses).toMatchObject([{ status: "paid", version: 2, amount: 120000, participant_ids: [payer.id] }]);
  await request(actor, "expenses", "DELETE", params, undefined, 400);
  await request(actor, "expenses", "DELETE", params, { expectedVersion: 1 }, 409);
  expect((await detail()).expenses).toMatchObject([{ version: 2, status: "paid", participant_ids: [payer.id] }]);
  await request(owner, "expenses", "DELETE", params, { expectedVersion: 2 });
  expect((await detail()).expenses).toHaveLength(0);
  await request(actor, "expenses", "PATCH", params, { expectedVersion: 2, status: "PENDING" }, 409);
});

test("trần chuyến gồm cả khoản chờ, từ chối thêm hoặc tăng mà không ghi dở", async () => {
  const { owner, tripId, payer, expense, detail } = await setup();
  await expense(MAX_TRIP_TOTAL_AMOUNT - 10, [payer.id], "PENDING");
  const bill = await expense(9, [payer.id]);
  const params = { tripId, expenseId: bill.id };
  await request(owner, "expenses", "PATCH", params, { expectedVersion: 1, amount: 10 });
  const before = (await detail()).expenses;
  expect(before.reduce((sum, e) => sum + e.amount, 0)).toBe(MAX_TRIP_TOTAL_AMOUNT);
  for (const status of ["PAID", "PENDING"]) {
    await request(owner, "expenses", "POST", { tripId }, { amount: 1, date: "2027-01-01", status,
      payerMemberId: payer.id, participantMemberIds: [payer.id], category: "FOOD", description: "Vượt trần" }, 400);
  }
  await request(owner, "expenses", "PATCH", params, { expectedVersion: 2, amount: 11, status: "PENDING" }, 400);
  expect((await detail()).expenses).toEqual(before);
});

test("Chỉ một thành viên được sắp xếp cùng phiên bản ngày", async () => {
  const { owner, tripId, days, detail, join } = await setup();
  const { actor } = await join("Biên tập");
  const dayId = days[0].id;
  // Dữ liệu có trước migration, ngày bắt đầu ở phiên bản 1.
  await db.activity.createMany({ data: ["A","B","C"].map((title, i) => ({
    dayId, title, orderIndex: i + 1, startTime: "09:00", durationMinutes: 30, category: "FOOD" as const,
  })) });
  const a = await detail();
  const b = await request<typeof a>(actor, "trip", "GET", { tripId });
  expect([a.days[0].version, b.days[0].version]).toEqual([1, 1]);
  const [x,y,z] = a.activities.map(item => item.id);
  const order = { dayId, ids: [z,x,y], expectedDayVersion: a.days[0].version };
  expect(await request(owner, "reorder", "POST", { tripId }, order)).toMatchObject({ dayVersion: 2 });
  await request(actor, "reorder", "POST", { tripId }, {
    dayId, ids: [y,x,z], expectedDayVersion: b.days[0].version,
  }, 409);
  await request(actor, "reorder", "POST", { tripId }, { dayId, ids: [x,y], expectedDayVersion: 2 }, 400);
  const current = await detail();
  expect(current.days[0].version).toBe(2);
  expect(current.activities.map(item => item.title)).toEqual(["C","A","B"]);
});

test("Chuyển hoạt động chỉ tăng phiên bản hai ngày khi thực sự đổi ngày", async () => {
  const { owner, tripId, days, add, detail } = await setup();
  const { id } = await add("A");
  await add("B");
  await add("C", { dayId: days[1].id });
  const params = { tripId, activityId: id };
  await request(owner, "activities", "PATCH", params, { expectedVersion: 1, dayId: days[0].id, note: "OK" });
  expect((await detail()).days.map(d => d.version)).toEqual([3,2,1]);
  const other = await setup();
  await request(owner, "activities", "PATCH", params, { expectedVersion: 2, dayId: other.days[0].id }, 404);
  expect(await request(owner, "activities", "PATCH", params, { expectedVersion: 2, dayId: days[1].id }))
    .toMatchObject({ previousDayVersion: 4, dayVersion: 3, version: 3 });
  const state = await detail();
  expect(state.days.map(d => d.version)).toEqual([4,3,1]);
  expect(state.activities.map(a => [a.title, a.order_index])).toEqual([["B",1],["C",1],["A",2]]);
});

test("Khoản chi gửi đồng thời và gửi lại khi đã chạm trần chỉ được ghi một lần", async () => {
  const { owner, tripId, payer, detail } = await setup();
  const body = { requestId: randomUUID(), amount: MAX_TRIP_TOTAL_AMOUNT, payerMemberId: payer.id,
    participantMemberIds: [payer.id], category: "FOOD", description: "Bữa trưa", date: "2027-01-01" };
  const send = () => request(owner, "expenses", "POST", { tripId }, body);
  const [a,b] = await Promise.all([send(), send()]);
  expect(a).toEqual(b);
  expect(a).toMatchObject({ version: 1 });
  await request(owner, "expenses", "PATCH", { tripId, expenseId: a.id }, { expectedVersion: 1, description: "Đã sửa" });
  expect(await send()).toEqual({ id: a.id, version: 2 });
  expect((await detail()).expenses).toMatchObject([{ id: a.id, description: "Đã sửa", participant_ids: [payer.id] }]);
});

test("Chi tiết chuyến chỉ tải địa điểm được tham chiếu, danh mục phân trang độc lập", async () => {
  const { owner, detail, add } = await setup();
  const ids = [await createPlace(), await createPlace(), await createPlace()];
  const prefix = randomUUID();
  for (const [i, id] of ids.entries()) {
    await db.place.update({ where: { id }, data: { name: prefix + i } });
  }
  expect((await detail()).places).toEqual([]);
  await add("A", { placeId: ids[1] });
  await add("B", { placeId: ids[1] });
  expect((await detail()).places.map(p => p.id)).toEqual([ids[1]]);
  const list = (q: string, page: number, limit: number, status = 200) =>
    request<{ id: string }[]>(owner, "places", "GET", {}, undefined, status,
      new URLSearchParams({ q, sort: "name", page: String(page), limit: String(limit) }));
  expect((await list(prefix.toUpperCase(), 1, 2)).map(p => p.id)).toEqual(ids.slice(0, 2));
  expect((await list(prefix, 2, 2)).map(p => p.id)).toEqual([ids[2]]);
  expect((await list(prefix + "1", 1, 50)).map(p => p.id)).toEqual([ids[1]]);
  await list(prefix, 1, 51, 400);
  await list(prefix, 0, 1, 400);
});

test("Sắp xếp 30 hoạt động giữ chỉ số liên tục và tăng phiên bản cả khi giữ nguyên", async () => {
  const { owner, days, tripId, detail } = await setup();
  const dayId = days[0].id;
  const ids = Array.from({ length: 30 }, () => randomUUID());
  await db.activity.createMany({ data: ids.map((id, i) => ({
    id, dayId, title: id, orderIndex: i + 1, startTime: "09:00", durationMinutes: 30, category: "FOOD" as const,
  })) });
  [ids[0], ids[29]] = [ids[29], ids[0]];
  for (const expectedDayVersion of [1, 2]) {
    await request(owner, "reorder", "POST", { tripId }, { dayId, ids, expectedDayVersion });
    const state = await detail();
    expect(state.days[0].version).toBe(expectedDayVersion + 1);
    expect(state.activities.map(a => [a.id, a.order_index])).toEqual(ids.map((id, i) => [id, i + 1]));
  }
});

test("Dịch ngày và mở rộng đồng thời giữ hoạt động, phiên bản và đếm địa điểm duy nhất", async () => {
  const { owner, tripId, days, add, detail } = await setup();
  const placeId = await createPlace();
  await add("Sáng", { placeId });
  await add("Chiều", { dayId: days[1].id, placeId });
  await add("Tự tạo");
  const before = await detail();
  await request(owner, "trip", "PATCH", { tripId }, { startDate: "2027-02-05", endDate: "2027-03-04" });
  const after = await detail();
  expect(after.days).toHaveLength(28);
  expect(after.days.at(-1)?.date).toBe("2027-03-04");
  expect(after.days.slice(0, 3)).toEqual(before.days.map((d, i) => ({ ...d, date: "2027-02-0" + (5 + i) })));
  expect(after.activities).toEqual(before.activities);
  const empty = await createTrip(owner);
  const list = await request<{ trips: object[] }>(owner, "trips", "GET", {});
  expect(list.trips).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: tripId, dayCount: 28, destinationCount: 1, memberCount: 1 }),
    expect.objectContaining({ id: empty, destinationCount: 0 }),
  ]));
});

test("Giữ ngày cũ khi kéo dài, dịch ngày đi và cắt ngày trống", async () => {
  const { owner, days, tripId, detail } = await setup();
  await request(owner, "trip", "PATCH", { tripId }, { endDate: "2027-01-05" });
  const expanded = (await detail()).days;
  expect(expanded.slice(0, 3).map(d => d.id)).toEqual(days.map(d => d.id));
  expect(expanded[4].date).toBe("2027-01-05");
  await request(owner, "trip", "PATCH", { tripId }, { startDate: "2027-01-04" });
  expect((await detail()).days.map(d => d.date)).toEqual(["2027-01-04", "2027-01-05"]);
});

async function expenseAttempts() {
  const { owner, tripId, payer, detail } = await setup();
  const first = { requestId: randomUUID(), amount: 90001, payerMemberId: payer.id,
    participantMemberIds: [payer.id], category: "FOOD", description: "Bữa trưa", date: "2027-01-01" };
  const second = { ...first, amount: 90002, requestId: randomUUID(), previousRequestIds: [first.requestId] };
  const post = (body: object, status: number | number[] = 200) =>
    request<{ id: string; version: number; code?: string }>(owner, "expenses", "POST", { tripId }, body, status);
  const patch = (expenseId: string, amount: number) =>
    request(owner, "expenses", "PATCH", { tripId, expenseId }, { expectedVersion: 1, amount });
  const rows = () => db.expense.findMany({ where: { tripId }, select: { amount: true, version: true } });
  return { first, second, post, patch, rows, owner, tripId, detail };
}

test("Cùng mã tạo nhưng khác số tiền bị từ chối", async () => {
  const { first, post, rows } = await expenseAttempts();
  await post(first);
  expect((await post({ ...first, amount: 90002 }, 409)).code).toBe("IDEMPOTENCY_CONFLICT");
  expect(await rows()).toEqual([{ amount: 90001, version: 1 }]);
});

test("Đối chiếu nội dung POST gốc sau khi PATCH, trả phiên bản hiện tại", async () => {
  const { first, post, patch, rows } = await expenseAttempts();
  const { id } = await post(first);
  await patch(id, 95000);
  expect(await post(first)).toEqual({ id, version: 2 });
  expect((await post({ ...first, amount: 95000 }, 409)).code).toBe("IDEMPOTENCY_CONFLICT");
  expect(await rows()).toEqual([{ amount: 95000, version: 2 }]);
});

test("R1 đã ghi, R2 nhận đích PATCH duy nhất", async () => {
  const { first, second, post, patch, rows } = await expenseAttempts();
  const { id } = await post(first);
  expect(await post(second, 409)).toMatchObject({
    code: "PREVIOUS_REQUEST_COMMITTED", expenseId: id, expenseVersion: 1, deleted: false,
  });
  expect(await rows()).toEqual([{ amount: 90001, version: 1 }]);
  await patch(id, second.amount);
  expect(await rows()).toEqual([{ amount: 90002, version: 2 }]);
  expect(await post(second, 409)).toMatchObject({ code: "PREVIOUS_REQUEST_COMMITTED", expenseVersion: 2 });
});

test("R2 đến trước, thay thế R1 và tổng chuyến chỉ tính R2", async () => {
  const { first, second, post, rows, detail, tripId } = await expenseAttempts();
  await post({ ...second, previousRequestIds: [first.requestId, second.requestId, first.requestId] });
  expect((await post(first, 409)).code).toBe("REQUEST_SUPERSEDED");
  expect(await db.expenseRequest.findMany({ where: { tripId, status: "SUPERSEDED" }, select: { requestId: true } }))
    .toEqual([{ requestId: first.requestId }]);
  expect(await rows()).toEqual([{ amount: 90002, version: 1 }]);
  expect((await detail()).expenses.reduce((sum, e) => sum + e.amount, 0)).toBe(90002);
});

test("R1 và R2 đồng thời chỉ một yêu cầu được ghi", async () => {
  const { first, second, post, rows } = await expenseAttempts();
  const [a, b] = await Promise.all([post(first, [200, 409]), post(second, [200, 409])]);
  if (a.id) expect(b.code).toBe("PREVIOUS_REQUEST_COMMITTED");
  else {
    expect(a.code).toBe("REQUEST_SUPERSEDED");
    expect(b.id).toBeTruthy();
  }
  expect(await rows()).toEqual([{ amount: a.id ? 90001 : 90002, version: 1 }]);
});

test("Không hồi sinh khoản chi đã xóa khi thử lại hoặc thay thế", async () => {
  const { first, second, post, rows, owner, tripId } = await expenseAttempts();
  const { id } = await post(first);
  await request(owner, "expenses", "DELETE", { tripId, expenseId: id }, { expectedVersion: 1 });
  expect((await post(first, 409)).code).toBe("EXPENSE_DELETED");
  expect(await post(second, 409)).toMatchObject({
    code: "PREVIOUS_REQUEST_COMMITTED", deleted: true, expenseId: null, expenseVersion: null,
  });
  expect(await rows()).toEqual([]);
});

test("Khoản chi cũ có ID xác định nhưng chưa có sổ yêu cầu không được coi là gửi lại thành công", async () => {
  const { first, second, post, tripId, rows } = await expenseAttempts();
  await post(first);
  await db.expenseRequest.deleteMany({ where: { tripId } });
  for (const body of [first, second]) expect((await post(body, 409)).code).toBe("IDEMPOTENCY_CONFLICT");
  expect(await rows()).toEqual([{ amount: 90001, version: 1 }]);
});

test("R2 sai thành viên không để lại dấu thay thế, R1 vẫn ghi được", async () => {
  const { first, second, post, tripId } = await expenseAttempts();
  await post({ ...second, participantMemberIds: ["unknown"] }, 400);
  expect(await db.expenseRequest.count({ where: { tripId } })).toBe(0);
  expect(await post(first)).toMatchObject({ version: 1 });
});

test("Metadata, trang cuối, bộ lọc và giỏ theo ID độc lập với trang đầu", async () => {
  const { owner, tripId } = await setup();
  const prefix = randomUUID();
  const ids = await createCatalog(prefix);
  const meta = await request<{ cities: string[]; categories: string[]; total: number }>(owner, "placeMeta", "GET", {});
  expect(meta.total).toBe(await db.place.count());
  expect(meta.cities).toEqual(expect.arrayContaining(["Đà Nẵng", "Huế"]));
  expect(meta.categories).toEqual(expect.arrayContaining(["Thiên nhiên", "Ẩm thực"]));
  for (const values of [meta.categories, meta.cities]) expect(new Set(values).size).toBe(values.length);
  const get = (ids: string, status = 200) =>
    request<{ id: string }[]>(owner, "places", "GET", {}, undefined, status, new URLSearchParams({ ids }));
  expect((await get(ids[49] + "," + ids[79])).map(p => p.id).sort()).toEqual([ids[49], ids[79]].sort());
  for (const invalid of ["", "x,", "x,x", ids.slice(0, 51).join(",")]) await get(invalid, 400);
  type Page = { items: { id: string }[]; hasMore: boolean };
  const page = (fields: Record<string, string>) => request<Page>(owner, "places", "GET", {}, undefined, 200,
    new URLSearchParams({ pageInfo: "1", q: prefix, sort: "name", ...fields }));
  expect((await page({})).items.map(p => p.id)).toEqual(ids.slice(0, 24));
  const last = await page({ page: "4" });
  expect(last.items.map(p => p.id)).toEqual(ids.slice(72));
  expect(last.hasMore).toBe(false);
  expect((await page({ city: "Huế", category: "Ẩm thực" })).items.map(p => p.id)).toEqual([ids[79]]);
  await request(owner, "favorite", "POST", { placeId: ids[79] });
  expect((await page({ saved: "1" })).items.map(p => p.id)).toEqual([ids[79]]);
  const suggestions = await request<Page>(owner, "suggestions", "GET", { tripId }, undefined, 200,
    new URLSearchParams({ q: prefix }));
  expect(suggestions.items).toHaveLength(24);
  expect(suggestions.hasMore).toBe(true);
});

function lookup(actor: Awaited<ReturnType<typeof account>>, tripId: string, ids: string[], status = 200) {
  return request<unknown[]>(actor, "expenseRequests", "GET", { tripId }, undefined, status,
    new URLSearchParams({ ids: ids.join(",") }));
}

test("Tra cứu sổ yêu cầu theo thứ tự, phân biệt đã tạo, thay thế, chưa nhận và đã xóa", async () => {
  const { first, second, post, owner, tripId } = await expenseAttempts();
  const { id } = await post(second);
  const unknown = randomUUID();
  const empty = { expenseId: null, expenseVersion: null, deleted: false };
  expect(await lookup(owner, tripId, [second.requestId, first.requestId, unknown])).toEqual([
    { requestId: second.requestId, status: "CREATED", expenseId: id, expenseVersion: 1, deleted: false },
    { requestId: first.requestId, status: "SUPERSEDED", ...empty },
    { requestId: unknown, status: "UNKNOWN", ...empty },
  ]);
  await request(owner, "expenses", "DELETE", { tripId, expenseId: id }, { expectedVersion: 1 });
  expect(await lookup(owner, tripId, [second.requestId])).toEqual([
    { requestId: second.requestId, status: "CREATED", ...empty, deleted: true },
  ]);
  for (const ids of [[], ["x"], [unknown, unknown], Array.from({ length: 34 }, () => randomUUID())])
    await lookup(owner, tripId, ids, 400);
});

test("Sổ yêu cầu cô lập theo thành viên và chuyến, chặn người ngoài", async () => {
  const { first, post, owner, tripId } = await expenseAttempts();
  await post(first);
  const other = await account("Bình");
  const ids = [first.requestId];
  await lookup(other, tripId, ids, 403);
  await db.tripMember.create({ data: { userId: other.id, tripId, role: "EDITOR" } });
  const hidden = [{ requestId: first.requestId, status: "UNKNOWN", expenseId: null, expenseVersion: null, deleted: false }];
  expect(await lookup(other, tripId, ids)).toEqual(hidden);
  expect(await lookup(owner, await createTrip(owner), ids)).toEqual(hidden);
});

test("Đối chiếu R1 sau khi R2 chuyển sang PATCH trả đúng phiên bản mới", async () => {
  const { first, second, post, patch, rows, owner, tripId } = await expenseAttempts();
  const { id } = await post(first);
  expect(await post(second, 409)).toMatchObject({ code: "PREVIOUS_REQUEST_COMMITTED", expenseId: id });
  await patch(id, second.amount);
  expect(await lookup(owner, tripId, [first.requestId])).toEqual([
    { requestId: first.requestId, status: "CREATED", expenseId: id, expenseVersion: 2, deleted: false },
  ]);
  expect(await rows()).toEqual([{ amount: 90002, version: 2 }]);
});

async function settlementCase() {
  const { owner, tripId, payer, join, detail, expense } = await setup();
  const { member, actor } = await join("B");
  await expense(120000, [payer.id, member.id]);
  const body = { requestId: randomUUID(), fromMemberId: member.id, toMemberId: payer.id, amount: 20000 };
  const pay = (changes: object = {}, status: number | number[] = 200, user = owner) =>
    request<{ id: string; code?: string }>(user, "settlements", "POST", { tripId }, { ...body, ...changes }, status);
  async function check(due: number, count: number) {
    const state = await detail();
    expect(state.settlements).toHaveLength(count);
    const { balances } = splitCost(state.members, state.expenses, state.settlements, tripId);
    expect(balances.find(b => b.memberId === payer.id)?.balance).toBe(due);
    expect(balances.find(b => b.memberId === member.id)?.balance).toBe(-due || 0);
  }
  return { pay, check, tripId, owner, actor, body };
}

test("Thanh toán 20.000 đ hai lần cùng requestId chỉ giảm nợ một lần", async () => {
  const { pay, check, tripId } = await settlementCase();
  const first = await pay();
  expect(await pay()).toEqual(first);
  await check(40000, 1);
  expect((await pay({ requestId: randomUUID() })).id).not.toBe(first.id);
  await check(20000, 2);
  const requestId = randomUUID();
  await pay({ amount: 30000, requestId }, 409);
  expect(await db.settlementRequest.count({ where: { tripId, requestId } })).toBe(0);
  await check(20000, 2);
});

test("Gửi lại sau tất toán, đổi nội dung và hoàn tác", async () => {
  const { pay, check, tripId, owner, body } = await settlementCase();
  const full = { amount: 60000 };
  const receipt = await pay(full);
  expect(await pay(full)).toEqual(receipt);
  await check(0, 1);
  await request(owner, "settlements", "DELETE", { tripId, settlementId: receipt.id });
  expect((await pay(full, 409)).code).toBe("SETTLEMENT_DELETED");
  await check(60000, 0);
  const requestId = randomUUID();
  await pay({ requestId });
  for (const diff of [{ amount: 25000 }, { fromMemberId: body.toMemberId, toMemberId: body.fromMemberId }]) {
    expect((await pay({ requestId, ...diff }, 409)).code).toBe("IDEMPOTENCY_CONFLICT");
  }
  await check(40000, 1);
});

test("Hai thanh toán đồng thời cùng mã chỉ có một biên lai", async () => {
  const { pay, check } = await settlementCase();
  const [a, b] = await Promise.all([pay(), pay()]);
  expect(a).toEqual(b);
  await check(40000, 1);
});

test("Hai mã khác nhau đồng thời không vượt dư nợ", async () => {
  const { pay, check, tripId } = await settlementCase();
  const send = () => pay({ requestId: randomUUID(), amount: 40000 }, [200, 409]);
  const results = await Promise.all([send(), send()]);
  expect(results.filter(r => r.id)).toHaveLength(1);
  expect(await db.settlementRequest.count({ where: { tripId } })).toBe(1);
  await check(20000, 1);
});

test("Mã thanh toán bắt buộc, tách theo người gửi và không cho VIEWER ghi", async () => {
  const { pay, check, tripId, actor } = await settlementCase();
  await pay({ requestId: undefined }, 400);
  await pay({ requestId: "bad" }, 400);
  const a = await pay();
  const b = await pay({}, 200, actor);
  expect(a.id).not.toBe(b.id);
  await db.tripMember.update({ where: { tripId_userId: { tripId, userId: actor.id } }, data: { role: "VIEWER" } });
  await pay({}, 403, actor);
  await request(actor, "settlements", "DELETE", { tripId, settlementId: b.id }, undefined, 403);
  await check(20000, 2);
});

test("PRC trip replay", async () => {
  const user = await account("An");
  const body = { requestId: randomUUID(), title: "Huế", destination: "Huế", startDate: "2027-01-01", endDate: "2027-01-03" };
  const send = (fields = {}, status = 200, actor = user) => request<{ id: string; code?: string }>(actor, "trips", "POST", {}, { ...body, ...fields }, status);
  const [a,b] = await Promise.all([send(),send()]);
  expect(a).toEqual(b);
  await request(user, "trip", "PATCH", { tripId: a.id }, { title: "Tên mới", endDate: "2027-01-04" });
  expect(await send()).toEqual(a);
  expect((await send({ title: "Khác" },409)).code).toBe("IDEMPOTENCY_CONFLICT");
  expect((await send({ requestId: randomUUID() })).id).not.toBe(a.id);
  expect((await send({},200,await account("B"))).id).not.toBe(a.id);
  await request(user, "trip", "DELETE", { tripId: a.id });
  expect((await send({},409)).code).toBe("TRIP_DELETED");
});

for (const batch of [false,true]) for (const deleted of [false,true])
  test("PRC replay " + (batch ? "Cart" : "Booking") + (deleted ? " deleted" : " changed"), async () => {
    const {owner,tripId,days} = await setup();
    const dayId = days[0].id;
    const placeIds = [await createPlace(),await createPlace()];
    const body = { dayId, requestId: randomUUID(), startTime: "08:00", ...(batch ? { placeIds } :
      { placeId: placeIds[0], title: "Đi chơi", durationMinutes: 30, category: "FOOD" }) };
    const send = (fields = {}, status = 200) => request<{ id: string; code?: string; version: number; dayVersion: number }>(
      owner,batch ? "batch" : "activities","POST",{tripId},{ ...body,...fields },status);
    const [a,b] = await Promise.all([send(),send()]);
    expect(a).toEqual(b);
    expect(a.dayVersion).toBe(2);
    const count = batch ? 2 : 1;
    expect(await db.activity.count({where:{dayId}})).toBe(count);
    const activityId = (await db.activity.findFirstOrThrow({where:{dayId}})).id;
    if (deleted) {
      await request(owner,"activities","DELETE",{tripId,activityId},{expectedVersion:1});
      expect((await send({},409)).code).toBe("ACTIVITY_DELETED");
      expect(await db.activity.count({where:{dayId}})).toBe(count-1);
    } else {
      await request(owner,"activities","PATCH",{tripId,activityId},{expectedVersion:1,title:"Tên mới"});
      expect(await send()).toMatchObject(batch ? {count,dayVersion:2} : {id:activityId,version:2,dayVersion:2});
      expect((await send(batch ? {placeIds:[...placeIds].reverse()} : {title:"Khác"},409)).code).toBe("IDEMPOTENCY_CONFLICT");
      expect((await send({requestId:randomUUID()})).dayVersion).toBe(3);
      expect(await db.activity.count({where:{dayId}})).toBe(2*count);
    }
  });

test("Không ghi sổ khi bị từ chối, không nhận vơ hoạt động cũ chưa có sổ", async () => {
  const { owner, days, tripId, join, add } = await setup();
  const { actor, member } = await join("B");
  await db.tripMember.update({ where: { id: member.id }, data: { role: "VIEWER" } });
  const requestId = randomUUID();
  const batch = { requestId, dayId: days[0].id, placeIds: ["missing"] };
  await request(actor, "batch", "POST", { tripId }, batch, 403);
  await add("Thử", { requestId }, actor, 403);
  await request(owner, "batch", "POST", { tripId }, batch, 404);
  expect(await db.activityRequest.count({ where: { tripId } })).toBe(0);
  await add("Cũ", { requestId });
  await db.activityRequest.deleteMany({ where: { tripId, requestId } });
  expect(await add("Cũ", { requestId }, owner, 409)).toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
  await request(owner, "trips", "POST", {}, { requestId, title: "Huế", destination: "Huế",
    startDate: "2027-01-01", endDate: "2027-01-03", place: "missing" }, 404);
  expect(await db.tripRequest.count({ where: { requestId } })).toBe(0);
});

for (const kind of ["notes", "checklist"] as const) {
  test("PRD " + kind + " không cho client cũ ghi đè hoặc xóa không kèm phiên bản", async () => {
    const { tripId, owner, join } = await setup();
    const { actor } = await join("B");
    const note = kind === "notes";
    const { id } = await request(owner, kind, "POST", { tripId },
      { requestId: randomUUID(), ...(note ? { content: "A" } : { label: "Áo" }) });
    const params = { tripId, [note ? "noteId" : "itemId"]: id };
    if (note) await db.note.update({ where: { id }, data: { content: "Mới" } });
    else await db.checklistItem.update({ where: { id }, data: { isChecked: true } });
    await request(actor, kind, "PATCH", params, note ? { content: "Cũ" } : { isChecked: false }, 400);
    await request(actor, kind, "DELETE", params, {}, 400);
    if (note) expect((await db.note.findUniqueOrThrow({ where: { id } })).content).toBe("Mới");
    else expect((await db.checklistItem.findUniqueOrThrow({ where: { id } })).isChecked).toBe(true);
  });
}

test("PRD hai biên tập viên sửa ghi chú, tải lại và xóa theo phiên bản", async () => {
  const { tripId, owner, join } = await setup();
  const a = (await join("A")).actor;
  const b = (await join("B")).actor;
  const { id: noteId } = await request(owner, "notes", "POST", { tripId }, { content: "Cũ", requestId: randomUUID() });
  const params = { tripId, noteId };
  const read = async (actor: typeof a) =>
    (await request<{ notes: { version: number; content: string }[] }>(actor, "trip", "GET", { tripId })).notes[0];
  const [first, second] = await Promise.all([read(a), read(b)]);
  expect(first.version).toBe(1);
  expect(second.version).toBe(1);
  expect(await request(a, "notes", "PATCH", params, { content: "A", expectedVersion: first.version }))
    .toMatchObject({ version: 2, content: "A" });
  await request(b, "notes", "PATCH", params, { content: "B", expectedVersion: second.version }, 409);
  await request(b, "notes", "DELETE", params, { expectedVersion: 1 }, 409);
  const latest = await read(b);
  expect(latest).toMatchObject({ version: 2, content: "A" });
  expect(await request(b, "notes", "PATCH", params, { content: "B", expectedVersion: latest.version }))
    .toMatchObject({ version: 3, content: "B" });
  await request(a, "notes", "DELETE", params, { expectedVersion: 3 });
  await request(b, "notes", "PATCH", params, { expectedVersion: 3, content: "C" }, 404);
  expect(await read(a)).toBeUndefined();
});

test("PRD trạng thái đích, sửa đồng thời và xóa vật dụng", async () => {
  const { tripId, owner, join, detail } = await setup();
  const a = (await join("A")).actor;
  const b = (await join("B")).actor;
  const { id: itemId } = await request(owner, "checklist", "POST", { tripId }, { label: "Áo", requestId: randomUUID() });
  const params = { tripId, itemId };
  const target = { expectedVersion: 1, isChecked: true };
  expect(await request(a, "checklist", "PATCH", params, target)).toMatchObject({ isChecked: true, version: 2 });
  await request(b, "checklist", "PATCH", params, target, 409);
  await request(b, "checklist", "PATCH", params, { label: "Cũ", expectedVersion: 1 }, 409);
  await request(b, "checklist", "DELETE", params, { expectedVersion: 1 }, 409);
  expect((await detail()).checklist[0]).toMatchObject({ label: "Áo", is_checked: true, version: 2 });
  const results = await Promise.all([a, b].map((actor, i) => request(actor, "checklist", "PATCH", params,
    { expectedVersion: 2, label: "Áo " + i }, [200, 409])));
  expect(results.filter(r => r.id === itemId)).toHaveLength(1);
  expect((await detail()).checklist[0]).toMatchObject({ version: 3, is_checked: true });
  await request(a, "checklist", "DELETE", params, { expectedVersion: 3 });
  await request(b, "checklist", "PATCH", params, { ...target, expectedVersion: 3 }, 404);
  await request(b, "checklist", "DELETE", params, { expectedVersion: 3 }, 404);
});

test("PRD VIEWER không thể ghi chú hay thay đổi đồ cần mang", async () => {
  const { tripId, owner, join } = await setup();
  const { actor, member } = await join("C");
  await db.tripMember.update({ where: { id: member.id }, data: { role: "VIEWER" } });
  for (const kind of ["notes", "checklist"] as const) {
    const body = { ...(kind === "notes" ? { content: "A" } : { label: "Áo" }), requestId: randomUUID() };
    const { id } = await request(owner, kind, "POST", { tripId }, body);
    const params = { tripId, [kind === "notes" ? "noteId" : "itemId"]: id };
    await request(actor, kind, "POST", { tripId }, body, 403);
    await request(actor, kind, "PATCH", params, { ...body, expectedVersion: 1 }, 403);
    await request(actor, kind, "DELETE", params, { expectedVersion: 1 }, 403);
  }
});

async function almostFull() {
  const ctx = await setup();
  const dayId = ctx.days[0].id;
  await db.activity.createMany({ data: Array.from({ length: 499 }, (_, i) => ({
    dayId, title: "Đi bộ", orderIndex: i + 1, startTime: "08:00", durationMinutes: 1,
    category: "SIGHTSEEING" as const, cost: 0, note: "",
  })) });
  return { ...ctx, dayId };
}

test("PRF ngày đầy vẫn replay và sắp xếp được, không thể thêm hay chuyển vào", async () => {
  const { owner, tripId, dayId, days, add } = await almostFull();
  const fields = { requestId: randomUUID() };
  const last = await add("Cuối", fields);
  expect((await add("Cuối", fields)).id).toBe(last.id);
  await add("Thừa", {}, owner, 400);
  expect(await db.activityRequest.count({ where: { tripId } })).toBe(1);
  const other = await add("Khác", { dayId: days[1].id });
  await request(owner, "activities", "PATCH", { tripId, activityId: other.id }, { dayId, expectedVersion: 1 }, 400);
  const ids = (await db.activity.findMany({ where: { dayId }, orderBy: { orderIndex: "asc" } })).map(a => a.id);
  expect(ids).toHaveLength(500);
  [ids[0], ids[1]] = [ids[1], ids[0]];
  await request(owner, "reorder", "POST", { tripId }, { dayId, ids, expectedDayVersion: 2 });
  expect(await db.activity.findUnique({ where: { id: ids[0] } })).toMatchObject({ orderIndex: 1 });
});

test("PRF không ghi một phần batch 499 + 2", async () => {
  const { owner, tripId, dayId } = await almostFull();
  await request(owner, "batch", "POST", { tripId }, {
    requestId: randomUUID(), dayId, placeIds: [await createPlace(), await createPlace()], startTime: "08:00",
  }, 400);
  expect(await db.activity.count({ where: { dayId } })).toBe(499);
  expect(await db.activityRequest.count({ where: { tripId } })).toBe(0);
});

test("PRF hai người cùng thêm mục cuối", async () => {
  const { owner, tripId, dayId, join } = await almostFull();
  const { actor } = await join("B");
  const rows = await Promise.all([owner, actor].map(user => request<{ id?: string; message?: string }>(
    user, "activities", "POST", { tripId }, { dayId, title: "Đi bộ", startTime: "09:00", durationMinutes: 1,
      category: "SIGHTSEEING", requestId: randomUUID() }, [200, 400])));
  expect(rows.filter(r => r.id)).toHaveLength(1);
  expect(rows.find(r => r.message)?.message).toContain("500");
  expect(await db.activity.count({ where: { dayId } })).toBe(500);
  expect(await db.activityRequest.count({ where: { tripId } })).toBe(1);
});

test("PRF từ chối body quá lớn trước khi phân tích", async () => {
  const { owner, tripId } = await setup();
  await request(owner, "expenses", "POST", { tripId }, { requestId: randomUUID(), description: "ế".repeat(50000) }, 413);
  expect(await db.expenseRequest.count({ where: { tripId } })).toBe(0);
});

test("PRF quá 100 người chia bị từ chối trước khi tra cứu thành viên, không ghi sổ", async () => {
  const { owner, payer, tripId } = await setup();
  const result = await request<{ message: string }>(owner, "expenses", "POST", { tripId }, {
    requestId: randomUUID(), payerMemberId: payer.id, participantMemberIds: Array.from({ length: 101 }, () => randomUUID()),
    description: "Ăn trưa", category: "FOOD", date: "2027-01-01", amount: 100,
  }, 400);
  expect(result.message).toContain("100 thành viên");
  expect(await db.expense.count({ where: { tripId } })).toBe(0);
  expect(await db.expenseRequest.count({ where: { tripId } })).toBe(0);
});

test("PRF hai lời mời tranh chỗ cuối, lời mời bị từ chối vẫn còn hiệu lực", async () => {
  const { owner, tripId } = await setup();
  const guests = [await account("B"), await account("C")];
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const ids = Array.from({ length: 98 }, () => randomUUID());
  try {
    await db.user.createMany({ data: ids.map(id => ({ id, name: "Thành viên" })) });
    await db.tripMember.createMany({ data: ids.map(userId => ({ tripId, userId, role: "VIEWER" as const })) });
    const invites = await Promise.all(guests.map(g => request(owner, "invites", "POST", { tripId },
      { email: g.email, role: "EDITOR" })));
    const results = await Promise.all(guests.map((g, i) => request<{ tripId?: string; message?: string }>(
      g, "accept", "POST", { invitationId: invites[i].id }, {}, [200, 400])));
    expect(results.filter(r => r.tripId === tripId)).toHaveLength(1);
    const rejected = results.findIndex(r => r.message?.includes("100 thành viên"));
    expect(rejected).toBeGreaterThanOrEqual(0);
    expect(await db.tripInvitation.findUnique({ where: { id: invites[rejected].id } })).toMatchObject({ status: "PENDING" });
    expect(await db.tripMember.count({ where: { tripId } })).toBe(100);
    await request(owner, "invites", "POST", { tripId }, { email: "full@example.org", role: "VIEWER" }, 400);
  } finally {
    log.mockRestore();
    await db.tripMember.deleteMany({ where: { tripId, userId: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: ids } } });
  }
});
