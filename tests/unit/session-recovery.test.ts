import { afterEach, expect, test, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { changeSession, connectSessionChannel, loadSession, observeSession, sessionStamp } from "@/services/session";
import { bindSessionCache } from "@/services/session-query";
import { accountMismatchCode, expectedUserHeader } from "@/lib/session-identity";
import { api } from "@/services/api";

afterEach(() => { changeSession(null); vi.unstubAllGlobals(); });

const me = { user: { id: "u", name: "An" } };
const user = { ...me.user, email: null, emailVerifiedAt: null, avatarUrl: "" };
const denied = () => Response.json({ message: "Hết phiên", code: "OLD", expenseVersion: 3 }, { status: 401 });

function mock(read: (path: string) => Response | Promise<Response>, refresh = () => Response.json({ ok: true })) {
  const calls = vi.fn(async (path: string) => {
    if (path === "/api/auth/me") return Response.json(me);
    if (path === "/api/auth/refresh") return refresh();
    return read(path);
  });
  vi.stubGlobal("fetch", calls);
  return (path: string) => calls.mock.calls.filter(([url]) => url === "/api/" + path).length;
}

test("GET chuyến bị 401 trước 60 giây tự khôi phục và đọc lại đúng một lần", async () => {
  let expired = true;
  const count = mock(() => expired ? denied() : Response.json({ id: "t" }), () => {
    expired = false;
    return Response.json({ ok: true });
  });
  await expect(api("trips/t")).resolves.toEqual({ id: "t" });
  expect(count("trips/t")).toBe(2);
  expect(count("auth/refresh")).toBe(1);
});

test("Nhiều GET đồng thời chỉ xoay token một lần", async () => {
  const seen = new Set<string>();
  const count = mock(path => {
    if (seen.has(path)) return Response.json(path);
    seen.add(path);
    return denied();
  });
  const paths = ["trips", "trips/t", "favorites"];
  const results = await Promise.allSettled(paths.map(path => api(path)));
  expect(count("auth/refresh")).toBe(1);
  for (const path of paths) expect(count(path)).toBe(2);
  expect(results.every(result => result.status === "fulfilled")).toBe(true);
});

test("401 đến muộn dùng phiên vừa khôi phục", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let old = true;
  const count = mock(async path => {
    if (!old) return Response.json({});
    if (path.endsWith("/slow")) await gate;
    return denied();
  }, () => { old = false; return Response.json({ ok: true }); });
  const slow = api("slow");
  try { await api("fast"); } finally { release(); }
  await slow;
  expect(count("auth/refresh")).toBe(1);
  expect(count("slow")).toBe(2);
});

test("401 sau khi đọc lại không kích hoạt vòng refresh thứ hai", async () => {
  const count = mock(denied);
  await expect(api("trips")).rejects.toMatchObject({ status: 401 });
  expect(count("trips")).toBe(2);
  expect(count("auth/refresh")).toBe(1);
});

test.each(["POST", "PATCH", "DELETE", "PUT"])("%s không gửi lại và giữ chi tiết lỗi", async method => {
  const count = mock(denied);
  await expect(api("trips/t", method, { expectedVersion: 3 })).rejects.toMatchObject({
    status: 401, code: "OLD", details: { expenseVersion: 3 },
  });
  expect(count("trips/t")).toBe(1);
  expect(count("auth/refresh")).toBe(1);
});

test.each(["refresh", "login", "register", "logout", "verify-email", "me"])("Không tự làm mới auth/%s", async route => {
  const fetch = vi.fn(denied);
  vi.stubGlobal("fetch", fetch);
  await expect(api("auth/" + route)).rejects.toMatchObject({ status: 401 });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test.each([401, 403, 503, 0])("Phân loại lỗi refresh %i", async status => {
  const count = mock(denied, () => {
    if (!status) throw new TypeError("offline");
    return new Response(null, { status });
  });
  await expect(api("trips")).rejects.toMatchObject({ status: status === 401 || status === 403 ? 401 : 503 });
  expect(count("trips")).toBe(1);
  expect(count("auth/refresh")).toBe(1);
});

test("HEAD không có body và cùng vòng làm mới với kiểm tra phiên định kỳ", async () => {
  let renewed = false;
  let heads = 0;
  let refreshes = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    if (url.endsWith("/me")) return renewed ? Response.json(me) :
      Response.json({ user: null }, { headers: { "X-Session-Renew": "1" } });
    if (url.endsWith("/refresh")) {
      refreshes++;
      renewed = true;
      return Response.json({ ok: true });
    }
    return new Response(null, { status: ++heads === 1 ? 401 : 200 });
  });
  const [session] = await Promise.all([loadSession(new AbortController().signal), api("trips", "HEAD")]);
  expect(session.user?.id).toBe("u");
  expect({ heads, refreshes }).toEqual({ heads: 2, refreshes: 1 });
});

test("Đổi tài khoản trong lúc chờ 401 không gửi truy vấn cũ sang phiên mới", async () => {
  const count = mock(() => {
    changeSession({ ...me.user, id: "new", email: null, emailVerifiedAt: null, avatarUrl: "" });
    return denied();
  });
  await expect(api("trips")).rejects.toMatchObject({ status: 409, code: accountMismatchCode });
  expect(count("trips")).toBe(1);
  expect(count("auth/refresh")).toBe(0);
});

test("Gắn danh tính cho cả request và refresh. 409 từ refresh không gửi lại", async () => {
  changeSession(user);
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    expect(new Headers(init.headers).get(expectedUserHeader)).toBe("u");
    return url.endsWith("/refresh") ? Response.json({ code: accountMismatchCode }, { status: 409 }) : denied();
  });
  vi.stubGlobal("fetch", fetch);
  await expect(api("trips/t", "PATCH", { title: "Tiêu đề cũ" })).rejects.toMatchObject({ status: 409, code: accountMismatchCode });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/trips/t", "/api/auth/refresh"]);
});

test("Lệch danh tính dừng ngay, các request công khai và đăng nhập không gắn header", async () => {
  changeSession(user);
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    const expected = url === "/api/trips/t" ? "u" : null;
    expect(new Headers(init.headers).get(expectedUserHeader)).toBe(expected);
    return expected ? Response.json({ code: accountMismatchCode }, { status: 409 }) : Response.json({});
  });
  vi.stubGlobal("fetch", fetch);
  await api("public/share/demo");
  await api("auth/login", "POST", {});
  await expect(api("trips/t", "PATCH", {})).rejects.toMatchObject({ status: 409, code: accountMismatchCode });
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(["/api/public/share/demo", "/api/auth/login", "/api/trips/t"]);
});

test("Broadcast hủy request và mutation cũ, xóa cache rồi đọc tài khoản từ cookie", async () => {
  const client = new QueryClient();
  changeSession(user);
  let receive!: (message: { data: object }) => void;
  const postMessage = vi.fn();
  vi.stubGlobal("window", {});
  vi.stubGlobal("BroadcastChannel", class {
    set onmessage(handler: typeof receive) { receive = handler; }
    postMessage = postMessage;
    close() {}
  });
  const fetch = vi.fn((path: string, init: RequestInit) => path.endsWith("/me")
    ? Promise.resolve(Response.json({ user: { ...user, id: "b" } }))
    : new Promise<Response>((_, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason))));
  vi.stubGlobal("fetch", fetch);
  const unbind = bindSessionCache(client);
  const disconnect = connectSessionChannel();
  client.setQueryData(["workspace", user.id, "trip"], { owner: user.id });
  client.getMutationCache().build(client, { mutationKey: ["trip-write", user.id] });
  try {
    const old = api("notes", "POST", { content: "Nháp" });
    const abort = expect(old).rejects.toMatchObject({ code: accountMismatchCode });
    receive({ data: { type: "account-changed", userId: "b" } });
    expect(client.getQueryData(["workspace", user.id, "trip"])).toBeUndefined();
    expect(client.getMutationCache().getAll()).toEqual([]);
    await abort;
    await vi.waitFor(() => expect(client.getQueryData(["auth", "me"])).toMatchObject({ user: { id: "b" } }));
    expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
    expect(postMessage).not.toHaveBeenCalled();
  } finally {
    disconnect?.();
    unbind();
    client.clear();
  }
});

test("503 không đổi epoch, 403 từ refresh yêu cầu xóa cache", async () => {
  const listener = vi.fn();
  const stop = observeSession(listener);
  try {
    const before = sessionStamp();
    for (const status of [503, 403]) {
      mock(denied, () => new Response(null, { status }));
      await expect(api("trips")).rejects.toMatchObject({ status: status === 503 ? 503 : 401 });
      if (status === 503) {
        expect(sessionStamp()).toEqual(before);
        expect(listener).not.toHaveBeenCalled();
      }
    }
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ user: null }), true);
  } finally { stop(); }
});
