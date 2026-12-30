import { cookies } from "next/headers";
import { getCurrentUser } from "@/server/auth/guards";
import { refreshHint, setRefreshHint } from "@/server/auth/session";
import { authEnv } from "@/server/env";
import { json } from "@/server/auth/http";
import { providers } from "@/server/services/oauthService";

export async function GET() {
  const jar = await cookies();
  try {
    const user = await getCurrentUser();
    const response = json({ user, providers: providers() });
    const hasRefresh = jar.has("tp_refresh_token");
    if (!user && hasRefresh) response.headers.set("X-Session-Renew", "1");
    // Bổ sung dấu hiệu cho phiên cũ và dọn khi cookie refresh đã mất.
    if (user && hasRefresh && !jar.has(refreshHint)) setRefreshHint(jar, authEnv().refresh.ttl);
    if (!hasRefresh && jar.has(refreshHint)) setRefreshHint(jar, 0);
    return response;
  } catch { return json({ message: "Không thể đọc phiên đăng nhập." }, 503); }
}
