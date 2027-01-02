import { completeProfileSchema, forgotSchema, loginSchema, registerSchema, resetSchema, verifySchema } from "@/lib/validation/auth";
import type { VerificationTokenType } from "@/generated/prisma/client";
import { getDb } from "../db";
import { appOrigin } from "../env";
import { hashPassword, randomToken, tokenHash, verifyPassword } from "../auth/crypto";
import { AuthError, requireAuth, safeUser } from "../auth/guards";
import { issue, lockUser, logout, rotate, setSession, type Metadata, type Tx } from "../auth/session";

const expired = () => new AuthError(400, "Liên kết không hợp lệ hoặc đã hết hạn.");
const badLogin = () => new AuthError(401, "Email hoặc mật khẩu không đúng.");

async function newLink(tx: Tx, userId: string, email: string, type: VerificationTokenType) {
  await tx.verificationToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } });
  const token = randomToken();
  const verify = type === "EMAIL_VERIFY";
  const expiresAt = new Date(Date.now() + (verify ? 1440 : 30) * 60000);
  await tx.verificationToken.create({ data: { userId, email, type, tokenHash: tokenHash(token), expiresAt } });
  return appOrigin() + (verify ? "/verify-email" : "/reset-password") + "?token=" + token;
}

function deliver(link?: string) {
  // Chỉ gửi sau commit. Tích hợp dịch vụ email trước khi triển khai production.
  if (link && process.env.NODE_ENV !== "production") console.info("Liên kết TravelPlan:", link);
}

async function register(input: unknown, meta: Metadata) {
  const { name, email, password } = registerSchema.parse(input);
  const passwordHash = await hashPassword(password);
  const result = await getDb().$transaction(async tx => {
    const user = await tx.user.create({ data: { name, email, passwordHash }, select: safeUser });
    const link = await newLink(tx, user.id, email, "EMAIL_VERIFY");
    return { user, link, pair: await issue(tx, user.id, meta) };
  });
  deliver(result.link);
  await setSession(result.pair);
  return { user: result.user };
}

async function login(input: unknown, meta: Metadata) {
  const { email, password } = loginSchema.parse(input);
  const db = getDb();
  const account = await db.user.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
  if (!await verifyPassword(password, account?.passwordHash) || !account) throw badLogin();
  const result = await db.$transaction(async tx => {
    await lockUser(tx, account.id);
    const user = await tx.user.findUnique({
      where: { id: account.id, passwordHash: account.passwordHash }, select: safeUser,
    });
    if (!user) throw badLogin();
    return { user, pair: await issue(tx, user.id, meta) };
  });
  await setSession(result.pair);
  return { user: result.user };
}

async function forgot(input: unknown) {
  const { email } = forgotSchema.parse(input);
  const link = await getDb().$transaction(async tx => {
    const user = await tx.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) return;
    await lockUser(tx, user.id);
    return newLink(tx, user.id, email, "PASSWORD_RESET");
  });
  deliver(link);
  return { message: "Nếu email tồn tại, liên kết đặt lại đã được tạo." };
}

async function updateProfile(input: unknown, complete: boolean, expected?: string | null) {
  const { id } = await requireAuth(expected);
  const email = complete ? completeProfileSchema.parse(input).email : null;
  const link = await getDb().$transaction(async tx => {
    await lockUser(tx, id);
    const user = await tx.user.findUniqueOrThrow({ where: { id }, select: safeUser });
    if (complete && user.email) throw new AuthError(409, "Tài khoản đã có email.");
    if (user.emailVerifiedAt) throw new AuthError(409, "Email đã được xác minh.");
    if (email) await tx.user.update({ where: { id }, data: { email, emailVerifiedAt: null } });
    const address = email ?? user.email;
    if (!address) throw new AuthError(400, "Vui lòng bổ sung email.");
    return newLink(tx, id, address, "EMAIL_VERIFY");
  });
  deliver(link);
  return { message: "Đã tạo liên kết xác minh. Vui lòng kiểm tra hộp thư." };
}

async function redeem(input: unknown, type: VerificationTokenType) {
  const reset = type === "PASSWORD_RESET" ? resetSchema.parse(input) : null;
  const data = reset ?? verifySchema.parse(input);
  const hash = tokenHash(data.token);
  const db = getDb();
  const row = await db.verificationToken.findUnique({ where: { tokenHash: hash } });
  const id = row?.userId;
  if (!row || !id || row.usedAt || row.type !== type || row.expiresAt <= new Date()) throw expired();
  const passwordHash = reset ? await hashPassword(reset.password) : null;
  await db.$transaction(async tx => {
    await lockUser(tx, id);
    const now = new Date();
    const used = await tx.verificationToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now },
    });
    if (!used.count) throw expired();
    await tx.user.update({
      where: { id, email: row.email }, data: passwordHash ? { passwordHash } : { emailVerifiedAt: now },
    });
    if (passwordHash) await tx.refreshToken.updateMany({
      where: { userId: id, revokedAt: null }, data: { revokedAt: now },
    });
  });
  if (passwordHash) await setSession();
  return { message: passwordHash ? "Đã đặt lại mật khẩu." : "Đã xác minh email." };
}

type Action = (input: unknown, meta: Metadata, expected?: string | null) => Promise<object>;
export const actions: Record<string, Action> = {
  login, register,
  refresh: async (_, meta, expected) => { await rotate(meta, expected); return { ok: true }; },
  logout: async () => { await logout(); return { ok: true }; },
  "verify-email": input => redeem(input, "EMAIL_VERIFY"),
  "reset-password": input => redeem(input, "PASSWORD_RESET"),
  "forgot-password": forgot,
  "complete-profile": (input, _, expected) => updateProfile(input, true, expected),
  "resend-verification": (_, __, expected) => updateProfile(null, false, expected),
};
