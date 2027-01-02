import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { accountMismatchCode, expectedUserHeader } from "@/lib/session-identity";
import { account, asActor, db, request, setup } from "./fixture";

test("Cookie của B từ chối đọc và ghi khi tab kỳ vọng A hoặc gửi header sai định dạng", async () => {
  const a = await account("A");
  const { owner: b, tripId, detail } = await setup();
  const before = await detail();
  const params = { tripId };
  for (const expected of [a.id, "id khong hop le", ""]) {
    const headers = { [expectedUserHeader]: expected };
    expect(await request(b, "trip", "GET", params, undefined, 409, undefined, headers)).toMatchObject({ code: accountMismatchCode });
    expect(await request(b, "notes", "POST", params, { content: "Nháp A", requestId: randomUUID() },
      409, undefined, headers)).toMatchObject({ code: accountMismatchCode });
  }
  expect(await detail()).toEqual(before);
  expect(await db.packingRequest.count({ where: { tripId } })).toBe(0);
  await request(b, "notes", "POST", params, { content: "Nháp B", requestId: randomUUID() });
  expect((await detail()).notes).toMatchObject([{ content: "Nháp B" }]);
  await request(b, "trip", "GET", params, undefined, 200, undefined, { [expectedUserHeader]: b.id });
});

test("Refresh sai tài khoản giữ nguyên họ token B", async () => {
  const { post } = await import("@/server/auth/http");
  const [a, b] = await Promise.all([account("A"), account("B")]);
  const refreshes = () => db.refreshToken.findMany({ where: { userId: b.id }, orderBy: { id: "asc" } });
  const before = await refreshes();
  const response = await asActor(b, () => post("refresh")(new Request("http://localhost/api/auth/refresh", {
    method: "POST", headers: { [expectedUserHeader]: a.id }, body: "{}",
  })));
  expect(response.status).toBe(409);
  expect(await response.json()).toMatchObject({ code: accountMismatchCode });
  expect(await refreshes()).toEqual(before);
});

test("POST Auth đếm byte, giữ body rỗng và lỗi JSON cũ", async () => {
  const { post } = await import("@/server/auth/http");
  const handler = post("logout");
  const send = (body?: string) => handler(new Request("http://localhost/api/auth/logout", { method: "POST", body }));
  const excessive = JSON.stringify("ế😀".repeat(1200));
  const edge = JSON.stringify("ế" + "a".repeat(8187));
  expect(Buffer.byteLength(edge)).toBe(8192);
  expect((await send(excessive)).status).toBe(413);
  expect((await send(edge)).status).toBe(200);
  expect((await send()).status).toBe(200);
  expect((await send("{")).status).toBe(400);
});
