import type { Tx } from "../auth/session";
import { AuthError } from "../auth/guards";

export function requireVersion<T>(row: T | null | undefined): T {
  if (!row) throw new AuthError(409, "Dữ liệu đã được thành viên khác cập nhật hoặc xóa. Vui lòng tải lại trước khi lưu.");
  return row;
}

export async function bumpDay(tx: Tx, tripId: string, id: string, version?: number) {
  const [day] = await tx.tripDay.updateManyAndReturn({
    where: { id, tripId, version }, data: { version: { increment: 1 } }, select: { version: true },
  });
  if (!day) throw new AuthError(409, "Danh sách hoạt động đã thay đổi. Vui lòng tải lại lịch trình.");
  return day.version;
}
