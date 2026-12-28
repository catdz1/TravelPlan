import { z } from "zod";

export const appOrigin = () => new URL(process.env.APP_URL || "http://localhost:3000").origin;
export const secureCookie = () => process.env.COOKIE_SECURE === "true";

const secret = z.string().trim().min(32).refine(s => !s.startsWith("replace-with-"));
const config = z.object({
  JWT_ACCESS_SECRET: secret,
  JWT_REFRESH_SECRET: secret,
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
}).refine(v => v.JWT_ACCESS_SECRET !== v.JWT_REFRESH_SECRET);

export function authEnv() {
  const result = config.safeParse(process.env);
  if (!result.success) throw new Error("Cấu hình JWT không hợp lệ.");
  const env = result.data;
  return {
    access: { key: new TextEncoder().encode(env.JWT_ACCESS_SECRET), ttl: env.ACCESS_TOKEN_TTL_SECONDS },
    refresh: { key: new TextEncoder().encode(env.JWT_REFRESH_SECRET), ttl: env.REFRESH_TOKEN_TTL_DAYS * 86400 },
  };
}
