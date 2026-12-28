import { test, expect } from "vitest";
import { rateLimit } from "@/server/auth/rate-limit";

test("cửa sổ trượt độc lập theo IP và route", () => {
  const route = "resend-verification";
  for (const t of [0, 100, 200]) expect(rateLimit("a", route, t).allowed).toBe(true);
  expect(rateLimit("a", route, 300).allowed).toBe(false);
  expect(rateLimit("b", route, 300).allowed).toBe(true);
  expect(rateLimit("a", "login", 300).allowed).toBe(true);
  expect(rateLimit("a", route, 900000).allowed).toBe(true);
  expect(rateLimit("a", route, 900001).allowed).toBe(false);
});
