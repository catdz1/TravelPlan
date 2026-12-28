import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const randomToken = () => randomBytes(32).toString("hex");
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
const prefix = "scrypt$16384$8$1$";

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return prefix + salt.toString("hex") + "$" + (await derive(password, salt)).toString("hex");
}

export async function verifyPassword(password: string, stored?: string | null) {
  // Cả email không tồn tại và tài khoản OAuth đều thực hiện cùng phép scrypt.
  const parts = stored?.startsWith(prefix) && /^([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(stored.slice(prefix.length));
  const salt = parts ? Buffer.from(parts[1], "hex") : Buffer.alloc(16);
  const expected = parts ? Buffer.from(parts[2], "hex") : Buffer.alloc(64);
  return timingSafeEqual(await derive(password, salt), expected) && !!parts;
}
