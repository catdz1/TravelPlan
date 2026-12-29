import { NextResponse, type NextRequest } from "next/server";
import { pageRedirect } from "@/lib/page-access";
import { userForAccessToken } from "@/server/auth/guards";
import { destinationTab, workspaceDestination } from "@/server/services/workspace";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const user = await userForAccessToken(request.cookies.get("tp_access_token")?.value);
  let target = pageRedirect(pathname, search, !!user);
  if (user) {
    const tab = destinationTab(target ?? pathname);
    if (tab) {
      const path = await workspaceDestination(user, tab);
      const suffix = target ? "" : search;
      target = path === pathname ? null : path + suffix;
    }
  }
  const response = target ? NextResponse.redirect(new URL(target, request.url)) : NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/", "/login", "/register", "/dashboard", "/favorites", "/invitations",
    "/workspace/:path*", "/trips/:path*", "/places/:path*", "/explore"],
};
