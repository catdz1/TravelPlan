import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalDb = globalThis as typeof globalThis & { prisma?: PrismaClient };

// Trì hoãn khởi tạo đến lần sử dụng đầu tiên để build không cần thông tin kết nối.
let client = globalDb.prisma;

export function getDb(): PrismaClient {
  if (client) return client;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Thiếu DATABASE_URL để kết nối PostgreSQL.");
  client = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  if (process.env.NODE_ENV !== "production") globalDb.prisma = client;
  return client;
}
