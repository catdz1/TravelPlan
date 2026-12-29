import { z } from "zod";

const email = z.string().trim().toLowerCase().max(254, "Email quá dài.").pipe(z.email("Email không hợp lệ."));
const password = z.string().min(8, "Cần ít nhất 8 ký tự.").max(128, "Tối đa 128 ký tự.")
  .regex(/\p{Lu}/u, "Cần ít nhất một chữ hoa.").regex(/\p{Ll}/u, "Cần ít nhất một chữ thường.")
  .regex(/[0-9]/, "Cần ít nhất một chữ số.");
const token = z.string().regex(/^[a-f0-9]{64}$/, "Liên kết không hợp lệ hoặc đã hết hạn.");
const confirmPassword = z.string();
const match = (v: { password: string; confirmPassword: string }) => v.password === v.confirmPassword;
const mismatch = { path: ["confirmPassword"], message: "Mật khẩu xác nhận không khớp." };

export const loginSchema = z.object({ email, password: z.string().min(1, "Nhập mật khẩu.").max(128, "Mật khẩu quá dài.") });
export const registerSchema = z.object({
  name: z.string().trim().min(1, "Nhập họ tên.").max(100, "Họ tên quá dài."),
  email, password, confirmPassword,
}).refine(match, mismatch);
export const forgotSchema = z.object({ email });
export const completeProfileSchema = forgotSchema;
export const verifySchema = z.object({ token });
export const resetSchema = z.object({ token, password, confirmPassword }).refine(match, mismatch);

export function sanitizeNextPath(raw?: string | null): string {
  const fallback = "/workspace";
  if (!raw || raw.length > 1500 || !raw.startsWith("/")) return fallback;
  try {
    let value = raw;
    for (let i = 0; i < 5; i++) {
      if (value.startsWith("//") || value.includes("\\") || /\p{Cc}/u.test(value)) return fallback;
      if (new URL(value, "https://travelplan.invalid").pathname.startsWith("//")) return fallback;
      const decoded = decodeURIComponent(value);
      if (decoded === value) return raw;
      value = decoded;
    }
  } catch { return fallback; }
  return fallback;
}
