import { ApiError } from "@/services/api";
import { accountMismatchCode } from "./session-identity";

export function feedback(error: unknown) {
  const status = error instanceof ApiError ? error.status : 0;
  if (status === 408 || status === 504 || (error instanceof Error && error.name === "TimeoutError"))
    return { kind: "timeout", message: "Hết thời gian chờ phản hồi. Hãy kiểm tra kết nối." };
  if (error instanceof ApiError) {
    const kind = status === 401 || error.code === accountMismatchCode ? "session" : status === 403 ? "forbidden" : status === 404 ? "missing"
      : status === 409 ? "conflict" : status >= 500 ? "server" : "request";
    return { kind, message: error.message };
  }
  if (error instanceof TypeError) return { kind: "offline", message: "Mất kết nối. Chưa nhận được phản hồi từ máy chủ." };
  return { kind: "unknown", message: "Chưa nhận được phản hồi. Hãy kiểm tra kết nối và thử lại." };
}
