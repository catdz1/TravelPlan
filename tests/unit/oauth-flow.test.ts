import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { oauth } from "@/server/services/oauthService";

const jar = vi.hoisted(() => new Map<string, string>());
const setSession = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (key: string, value: string) => jar.set(key, value),
    get: (key: string) => ({ value: jar.get(key) }),
  }),
}));
vi.mock("@/server/auth/session", () => ({ setSession, issue: vi.fn(), lockUser: vi.fn() }));
vi.mock("@/server/db", () => ({
  getDb: () => ({
    $transaction: async (run: (tx: object) => Promise<void>) => run({
      oAuthAccount: { findUnique: async () => null },
      user: { create: async ({ data }: { data: { email?: string } }) => ({ id: "u", email: data.email }) },
    }),
  }),
}));

const origin = "https://app.example.org";

beforeEach(() => {
  jar.clear();
  setSession.mockClear();
  vi.stubEnv("APP_URL", origin);
  for (const key of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "GOOGLE_CLIENT_SECRET", "GOOGLE_CLIENT_ID"]) {
    vi.stubEnv(key, randomBytes(32).toString("hex"));
  }
  vi.stubEnv("GOOGLE_REDIRECT_URI", origin + "/api/auth/google/callback");
});
afterEach(() => { vi.unstubAllEnvs(); });

async function begin(modal: boolean, next: string) {
  const query = new URLSearchParams({ next, source: modal ? "modal" : "page" });
  const response = await oauth("GOOGLE")(new Request(origin + "/api/auth/google?" + query));
  const target = new URL(response.headers.get("location")!);
  expect(target.origin).toBe("https://accounts.google.com");
  expect(target.searchParams.get("code_challenge_method")).toBe("S256");
  expect(target.searchParams.has("code_challenge")).toBe(true);
  expect(target.searchParams.has("source")).toBe(false);
  return target.searchParams.get("state")!;
}

async function callback(state: string, options: Record<string, string>) {
  const query = new URLSearchParams({ state, ...options });
  const response = await oauth("GOOGLE", true)(new Request(origin + "/api/auth/google/callback?" + query));
  expect(response.headers.get("cache-control")).toBe("no-store");
  const location = new URL(response.headers.get("location")!);
  expect(location.origin).toBe(origin);
  for (const key of ["state", "code", "token"]) expect(location.searchParams.has(key)).toBe(false);
  return location;
}

test.each([true, false])("Hủy Google giữ đúng nguồn đã ký, modal %s", async modal => {
  const state = await begin(modal, "/invitations");
  const target = await callback(state, { error: "access_denied", source: modal ? "page" : "modal" });
  expect(target.pathname).toBe(modal ? "/" : "/login");
  expect(target.searchParams.get("error")).toBe("oauth_cancelled");
  expect(target.searchParams.get("provider")).toBe("google");
  expect(target.searchParams.get("auth")).toBe(modal ? "login" : null);
  expect(target.searchParams.get("next")).toBe("/invitations");
  const again = await callback(state, { source: "modal" });
  expect(again.pathname).toBe("/login");
  expect(again.searchParams.get("error")).toBe("oauth_state");
  expect(setSession).not.toHaveBeenCalled();
});

test("Trạng thái không khớp không cho phép điều hướng theo callback", async () => {
  await begin(true, "/invitations");
  const target = await callback("0".repeat(64), { next: "//other.example" });
  expect(target.searchParams.get("auth")).toBe("login");
  expect(target.searchParams.get("error")).toBe("oauth_state");
  expect(target.searchParams.has("next")).toBe(false);
  expect(setSession).not.toHaveBeenCalled();
});

test.each([true, false])("Hủy Google không giữ đích ngoài ứng dụng, modal %s", async modal => {
  const state = await begin(modal, "https://evil.example");
  const target = await callback(state, { error: "access_denied", next: "https://evil.example" });
  expect(target.pathname).toBe(modal ? "/" : "/login");
  expect(target.searchParams.get("error")).toBe("oauth_cancelled");
  expect(target.searchParams.has("next")).toBe(false);
  expect(setSession).not.toHaveBeenCalled();
});

test.each([true, false])("Không phản chiếu liên kết riêng khi Google gặp lỗi, modal %s", async modal => {
  const state = await begin(modal, "/invitations?token=private");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({}, { status: 400 })));
  const target = await callback(state, { code: "sample" });
  expect(target.searchParams.get("error")).toBe("oauth_failed");
  expect(target.searchParams.has("next")).toBe(false);
  expect(setSession).not.toHaveBeenCalled();
});

test.each([
  [true, "/workspace/budget", true, "/workspace/budget"],
  [false, "/%252Fevil.example", true, "/workspace"],
  [true, "/invitations", false, "/complete-profile?next=%2Finvitations"],
] as const)("Google thành công, modal %s, đích %s, có email %s", async (modal, next, hasEmail, expected) => {
  const state = await begin(modal, next);
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ access_token: "sample" }))
    .mockResolvedValueOnce(Response.json({ sub: "1", name: "Hà", email: hasEmail ? "ha@example.org" : null })));
  const target = await callback(state, { code: "sample", next: "//evil.example" });
  expect(target.pathname + target.search).toBe(expected);
  expect(setSession).toHaveBeenCalledTimes(1);
});

test("Nhà cung cấp chưa cấu hình chuyển về đúng điểm mở", async () => {
  vi.stubEnv("FACEBOOK_CLIENT_ID", "");
  const response = await oauth("FACEBOOK")(new Request(origin + "/api/auth/facebook?source=modal"));
  const target = new URL(response.headers.get("location")!);
  expect(target.searchParams.get("auth")).toBe("login");
  expect(target.searchParams.get("error")).toBe("oauth_not_configured");
});
