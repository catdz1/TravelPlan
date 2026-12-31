export const MAX_TRIP_DAYS = 30;
export const MAX_ACTIVITIES_PER_DAY = 500;
export const activityLimitMessage = `Mỗi ngày có tối đa ${MAX_ACTIVITIES_PER_DAY} hoạt động.`;
export const MAX_TRIP_MEMBERS = 100;
export const memberLimitMessage = `Mỗi chuyến đi có tối đa ${MAX_TRIP_MEMBERS} thành viên.`;
// Chặn cả mảng thô chứa nhiều ID trùng trước khi chuẩn hóa danh sách người chia.
export const MAX_PARTICIPANT_IDS = 500;
export const MAX_NOTE_LENGTH = 4000;
export const MAX_CHECKLIST_LENGTH = 250;
export const MAX_EXPENSE_DESCRIPTION = 500;
export const MAX_ACTIVITY_TITLE = 200;
export const MAX_VND = 2_147_483_647;
// Đủ cho 500 ID dài 160 ký tự và các trường còn lại.
export const MAX_BODY_BYTES = 128 * 1024;
