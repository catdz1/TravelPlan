import { beforeEach, afterEach, vi, expect, test } from "vitest";
import { signToken, verifyToken } from "@/server/auth/jwt";
import { authEnv } from "@/server/env";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-28T07:00:00Z"));
  vi.stubEnv("JWT_ACCESS_SECRET", "a".repeat(32));
  vi.stubEnv("JWT_REFRESH_SECRET", "b".repeat(32));
  vi.stubEnv("ACCESS_TOKEN_TTL_SECONDS", undefined);
  vi.stubEnv("REFRESH_TOKEN_TTL_DAYS", undefined);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

test.each(["access", "refresh"] as const)("ký, kiểm tra và hết hạn %s", async type => {
  const { token, ttl } = await signToken(type, "u", "f");
  expect(ttl).toBe(type === "access" ? 900 : 604800);
  expect(await verifyToken(type, token)).toEqual({ userId: "u", familyId: "f" });
  expect(await verifyToken(type === "access" ? "refresh" : "access", token)).toBeNull();
  vi.advanceTimersByTime(ttl * 1000);
  expect(await verifyToken(type, token)).toBeNull();
});

test("từ chối sai secret và kiểm tra type độc lập với chữ ký", async () => {
  const { token } = await signToken("access", "u", "f");
  vi.stubEnv("JWT_ACCESS_SECRET", "c".repeat(32));
  expect(await verifyToken("access", token)).toBeNull();
  vi.stubEnv("JWT_REFRESH_SECRET", "a".repeat(32));
  expect(await verifyToken("refresh", token)).toBeNull();
});

test("không dùng khóa trùng hoặc ngắn", () => {
  vi.stubEnv("JWT_REFRESH_SECRET", "a".repeat(32));
  expect(authEnv).toThrow();
  vi.stubEnv("JWT_REFRESH_SECRET", "b".repeat(31));
  expect(authEnv).toThrow();
});
