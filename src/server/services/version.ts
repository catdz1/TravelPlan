import { AuthError } from "../auth/guards";

export function requireVersion<T>(row: T | null | undefined): T {
  if (!row) throw new AuthError(409, "Dữ liệu đã được thành viên khác cập nhật hoặc xóa. Vui lòng tải lại trước khi lưu.");
  return row;
}
