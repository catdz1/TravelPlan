import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const host = "127.0.0.1";
const secret = () => randomBytes(32).toString("hex");
async function freePort(port = 0) {
  const probe = createServer();
  await new Promise((resolve, reject) => probe.once("error", reject).listen(port, host, resolve));
  const selected = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  return selected;
}

const port = Number(process.env.E2E_REAL_PORT ?? 3100);
if (!Number.isInteger(port) || port < 1024 || port > 65535 || port === 3000) throw Error("Cổng E2E không hợp lệ.");
await freePort(port);
const pgPort = String(await freePort());
const password = secret();
const origin = "http://" + host + ":" + port;
const env = {
  ...process.env, APP_URL: origin, PORT: String(port), E2E_REAL_PORT: String(port),
  DATABASE_URL: "postgresql://qa:" + password + "@" + host + ":" + pgPort + "/travelplan_test",
  E2E_REAL_RUN: secret(), JWT_ACCESS_SECRET: secret(), JWT_REFRESH_SECRET: secret(),
  COOKIE_SECURE: "false", ACCESS_TOKEN_TTL_SECONDS: "900", REFRESH_TOKEN_TTL_DAYS: "7",
  NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "production",
};
const dir = mkdtempSync(join(tmpdir(), "travelplan-e2e-"));
const data = join(dir, "data");
const pw = join(dir, "password");
const next = "node_modules/next/dist/bin/next";
let server, command, interrupted = false;
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => {
  interrupted = true;
  command?.kill();
});

function pg(bin, args) {
  execFileSync(bin, args, { windowsHide: true, stdio: ["ignore", "ignore", "inherit"],
    env: { ...env, PGPASSWORD: password }, timeout: 60000 });
}
function node(args) {
  if (interrupted) throw Error("Đã ngắt kiểm thử.");
  return spawn(process.execPath, args, { windowsHide: true, stdio: "inherit", env });
}
async function run(...args) {
  command = node(args);
  const code = await new Promise((resolve, reject) => command.once("error", reject).once("exit", resolve));
  command = undefined;
  if (code !== 0 || interrupted) throw Error("Lệnh thất bại: " + args.join(" "));
}

async function start() {
  server = node([next, "start", "-H", host, "-p", String(port)]);
  for (let i = 0; i < 100 && !interrupted && server.exitCode === null; i++) {
    try {
      const res = await fetch(origin + "/api/auth/me", { signal: AbortSignal.timeout(2000) });
      if (res.ok && (await res.json()).user === null) return;
    } catch { /* Đợi máy chủ lắng nghe. */ }
    await delay(200);
  }
  throw Error("Không khởi động được Next.js.");
}

try {
  writeFileSync(pw, password + "\n", { mode: 0o600 });
  pg("initdb", ["-D", data, "--no-locale", "-E", "UTF8", "-U", "qa", "-A", "scram-sha-256", "--pwfile=" + pw]);
  rmSync(pw);
  const options = "-h " + host + " -p " + pgPort + " -c unix_socket_directories=";
  pg("pg_ctl", ["-D", data, "-l", join(dir, "postgres.log"), "-o", options, "-w", "start"]);
  pg("createdb", ["-h", host, "-p", pgPort, "-U", "qa", "travelplan_test"]);
  await run("node_modules/prisma/build/index.js", "migrate", "deploy");
  await run("--import", "tsx", "prisma/seed.ts");
  if (!existsSync(".next/BUILD_ID")) await run(next, "build");
  await start();
  await run("node_modules/@playwright/test/cli.js", "test", "--config=playwright.real.config.ts", ...process.argv.slice(2));
} finally {
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const stopped = new Promise(resolve => server.once("exit", resolve));
    server.kill();
    const timer = setTimeout(() => server.kill("SIGKILL"), 5000);
    await stopped;
    clearTimeout(timer);
  }
  if (existsSync(join(data, "postmaster.pid"))) pg("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  console.log("Đã dừng máy chủ và dọn PostgreSQL tạm.");
}
