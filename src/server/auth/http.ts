import { NextResponse } from "next/server";
import { isIP } from "node:net";
import { ZodError } from "zod";
import { appOrigin } from "../env";
import { actions } from "../services/authService";
import { AuthError } from "./guards";
import { rateLimit } from "./rate-limit";
import { readBody } from "../services/body";
import { expectedUserHeader } from "@/lib/session-identity";

export function metadata(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return {
    ipAddress: ip && isIP(ip) ? ip : "local",
    userAgent: request.headers.get("user-agent")?.slice(0, 512) ?? null,
  };
}

export function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== appOrigin()) throw new AuthError(403, "Nguồn yêu cầu không hợp lệ.");
}

export function post(route: string) {
  return async function handler(request: Request) {
    try {
      checkOrigin(request);
      const meta = metadata(request);
      if (!rateLimit(meta.ipAddress, route).allowed) throw new AuthError(429, "Quá nhiều yêu cầu. Vui lòng thử lại sau.");
      const body = await readBody(request, 8192, {});
      return json(await actions[route](body, meta, request.headers.get(expectedUserHeader)));
    } catch (error) {
      if (error instanceof AuthError)
        return json({ message: error.status === 413 ? "Dữ liệu quá dài." : error.message, code: error.code }, error.status);
      if (error instanceof ZodError || error instanceof SyntaxError) return json({ message: "Dữ liệu không hợp lệ. Vui lòng kiểm tra lại." }, 400);
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        return json({ message: "Email đã được đăng ký." }, 409);
      }
      return json({ message: "Không thể xử lý yêu cầu lúc này. Vui lòng thử lại sau." }, 500);
    }
  };
}
