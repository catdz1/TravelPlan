import { cookies } from "next/headers";
import { getCurrentUser } from "@/server/auth/guards";
import { json } from "@/server/auth/http";
import { providers } from "@/server/services/oauthService";

export async function GET() {
  const jar = await cookies();
  try {
    const user = await getCurrentUser();
    const response = json(user ? { user, providers: providers() } : { user: null });
    if (!user && jar.has("tp_refresh_token")) response.headers.set("X-Session-Renew", "1");
    return response;
  } catch { return json({ message: "Không thể đọc phiên đăng nhập." }, 503); }
}
