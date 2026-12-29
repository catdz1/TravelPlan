import { getDb } from "@/server/db";
import { tokenSchema } from "@/lib/validation/collab";

// Next đưa cả URL gốc vào RSC nếu dùng rewrite. Chỉ lấy trang chung từ
// chính tiến trình Next, không chuyển tiếp Host, cookie hay token của khách.
export async function GET(request: Request, ctx: { params: Promise<{ shareToken: string }> }) {
  const token = tokenSchema.safeParse((await ctx.params).shareToken);
  const found = token.success && process.env.DATABASE_URL && await getDb().trip.findUnique({
    where: { shareToken: token.data, shareAccess: "PUBLIC", isTemplate: false }, select: { id: true },
  });
  // /s không có mã nên trả giao diện 404. Chỉ nâng lên 200 khi DB xác nhận liên kết.
  const shell = await fetch("http://127.0.0.1:" + (process.env.PORT || 3000) + "/s", {
    cache: "no-store", headers: request.headers.get("rsc") === "1" ? { RSC: "1" } : {},
  });
  return new Response(shell.body, {
    status: !shell.ok && shell.status !== 404 ? shell.status : found ? 200 : 404,
    headers: {
      "Content-Type": shell.headers.get("Content-Type") || "text/html; charset=utf-8",
      "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
    },
  });
}
