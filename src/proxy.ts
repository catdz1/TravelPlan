import { NextResponse, type NextRequest } from "next/server";
import { pageRedirect } from "@/lib/page-access";
import { userForAccessToken } from "@/server/auth/guards";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const user = await userForAccessToken(request.cookies.get("tp_access_token")?.value);
  const target = pageRedirect(pathname, search, !!user);
  const response = target ? NextResponse.redirect(new URL(target, request.url)) : NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/", "/login", "/register", "/dashboard", "/favorites", "/invitations",
    "/trips/:path*", "/places/:path*", "/explore"],
};
