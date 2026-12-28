import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

// CLI và tsx chạy ngoài Next.js. Biến môi trường đã đặt luôn được ưu tiên.
if (existsSync(".env.local")) loadEnvFile(".env.local");
