import { createHash } from "node:crypto";

export class CreateConflict extends Error {
  constructor(public code: "IDEMPOTENCY_CONFLICT" | "TRIP_DELETED" | "ACTIVITY_DELETED" | "PACKING_DELETED") {
    super(code === "TRIP_DELETED" ? "Chuyến đi đã bị xóa. Không thể tạo lại bằng mã cũ."
      : code === "ACTIVITY_DELETED" ? "Hoạt động đã bị xóa. Không thể thêm lại bằng mã cũ."
      : code === "PACKING_DELETED" ? "Ghi chú hoặc vật dụng đã bị xóa. Không thể thêm lại bằng mã cũ."
      : "Mã yêu cầu đã được dùng cho nội dung khác. Vui lòng kiểm tra trước khi tạo mới.");
  }
}

// Dữ liệu đã qua Zod và áp dụng mặc định. Sắp xếp khóa, giữ thứ tự mảng vì nó quyết định giờ đến.
export function createHashKey(body: Record<string, unknown>) {
  const keys = Object.keys(body).filter(k => k !== "requestId" && body[k] != null).sort();
  const fields = keys.map(k => [k, body[k]]);
  return createHash("sha256").update(JSON.stringify(fields)).digest("hex");
}
