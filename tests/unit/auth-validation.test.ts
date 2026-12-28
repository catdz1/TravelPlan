import { test, expect } from "vitest";
import { registerSchema, loginSchema, forgotSchema, resetSchema, completeProfileSchema } from "@/lib/validation/auth";

const email = "  TEST@example.com ";
const password = "Abcdefg1";
const fields = { name: " Hà ", email, password, confirmPassword: password };

test("chuẩn hóa email và họ tên", () => {
  expect(registerSchema.parse(fields)).toMatchObject({ name: "Hà", email: "test@example.com" });
  expect(loginSchema.parse(fields)).toEqual({ email: "test@example.com", password });
  expect(loginSchema.safeParse({ email, password: "" }).success).toBe(false);
  for (const schema of [forgotSchema, completeProfileSchema]) {
    expect(schema.parse({ email })).toEqual({ email: "test@example.com" });
    expect(schema.safeParse({ email: "sai@" }).success).toBe(false);
  }
});

test("đăng ký và đặt lại cùng quy tắc mật khẩu", () => {
  const input = { ...fields, token: "a".repeat(64) };
  for (const schema of [registerSchema, resetSchema]) {
    expect(schema.safeParse(input).success).toBe(true);
    for (const value of ["Abc1", "abcdefgh1", "ABCDEFGH1", "Abcdefghi"]) {
      expect(schema.safeParse({ ...input, password: value, confirmPassword: value }).success).toBe(false);
    }
    expect(schema.safeParse({ ...input, confirmPassword: "khác" }).success).toBe(false);
  }
  expect(resetSchema.safeParse(fields).success).toBe(false);
});
