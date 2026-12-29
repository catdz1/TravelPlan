import { test, expect } from "vitest";
import { hashPassword, verifyPassword, randomToken, tokenHash } from "@/server/auth/crypto";
import { sanitizeNextPath } from "@/lib/validation/auth";

test("scrypt dùng salt riêng, kiểm tra mật khẩu và xử lý tài khoản OAuth", async () => {
  const password = "ThửNghiệm123";
  const hash = await hashPassword(password);
  expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{128}$/);
  expect(await hashPassword(password)).not.toEqual(hash);
  expect(await verifyPassword(password, hash)).toBe(true);
  expect(await verifyPassword("Sai12345", hash)).toBe(false);
  expect(await verifyPassword(password, null)).toBe(false);
  expect(await verifyPassword(password, hash.slice(1))).toBe(false);
});

test("token có 32 byte ngẫu nhiên và được băm SHA-256", () => {
  expect(randomToken()).toMatch(/^[a-f0-9]{64}$/);
  expect(tokenHash("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("next chỉ chấp nhận đường dẫn nội bộ", () => {
  for (const input of [null, "", "//other", "/\\other", "https://other", "javascript:void(0)", "/%0d%0a", "/%252fother", "/a/..//other", "/\t/other"]) {
    expect(sanitizeNextPath(input)).toBe("/workspace");
  }
  expect(sanitizeNextPath("/share?q=H%E1%BB%99i#abc")).toBe("/share?q=H%E1%BB%99i#abc");
});
