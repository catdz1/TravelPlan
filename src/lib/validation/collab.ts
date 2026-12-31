import { MAX_EXPENSE_DESCRIPTION, MAX_PARTICIPANT_IDS, MAX_TRIP_MEMBERS, MAX_VND } from "./limits";
import { MAX_PREVIOUS_REQUESTS } from "../expense-request";
import { z } from "zod";
import { expectedVersion, idSchema } from "./trip";

// PostgreSQL INTEGER. Giới hạn tổng bao gồm cả chứng từ chờ xác nhận.
export const MAX_EXPENSE_AMOUNT = MAX_VND;
export const MAX_TRIP_TOTAL_AMOUNT = MAX_VND;
export const totalLimitMessage = "Tổng khoản chi kể cả chờ xác nhận không được vượt 2.147.483.647 đ.";
export const amountSchema = z.number("Nhập số tiền.").refine(
  value => Number.isSafeInteger(value) && value > 0 && value <= MAX_EXPENSE_AMOUNT,
  "Số tiền phải là số nguyên từ 1 đến 2.147.483.647 đ.",
);

export function withinTripLimit(otherExpenses: number, amount: number) {
  const total = otherExpenses + amount;
  return Number.isSafeInteger(total) && total <= MAX_TRIP_TOTAL_AMOUNT;
}
export const participants = z.array(idSchema).min(1, "Chọn ít nhất một thành viên.")
  .max(MAX_PARTICIPANT_IDS, `Danh sách tối đa ${MAX_PARTICIPANT_IDS} mã thành viên.`)
  .transform(ids => [...new Set(ids)])
  .refine(ids => ids.length <= MAX_TRIP_MEMBERS, `Chỉ được chia cho tối đa ${MAX_TRIP_MEMBERS} thành viên.`);

export const expenseSchema = z.strictObject({
  date: z.iso.date(), category: z.enum(["ACCOMMODATION", "FOOD", "TRANSPORT", "SIGHTSEEING", "SHOPPING"]),
  description: z.string().trim().min(1).max(MAX_EXPENSE_DESCRIPTION), amount: amountSchema,
  status: z.enum(["PAID", "PENDING"]).optional(),
  payerMemberId: idSchema, participantMemberIds: participants,
});
// Một yêu cầu hiện tại và tối đa 32 yêu cầu trước của cùng bản nháp.
export const expenseRequestIds = z.string().max(37 * (MAX_PREVIOUS_REQUESTS + 1))
  .transform(value => value.split(","))
  .pipe(z.array(z.uuid()).min(1).max(MAX_PREVIOUS_REQUESTS + 1))
  .refine(ids => new Set(ids).size === ids.length, "Mã yêu cầu bị trùng.");

export const createExpense = expenseSchema.extend({
  requestId: z.uuid().optional(),
  previousRequestIds: z.array(z.uuid()).max(MAX_PREVIOUS_REQUESTS).optional(),
}).refine(v => !v.previousRequestIds?.length || !!v.requestId, "Thiếu mã yêu cầu hiện tại.");
export const expensePatch = expenseSchema.partial().extend({ expectedVersion }).refine(v => Object.keys(v).length > 1, "Chưa có thay đổi.");
export const transferSchema = z.strictObject({
  requestId: z.uuid(), fromMemberId: z.string().trim().pipe(idSchema), toMemberId: z.string().trim().pipe(idSchema), amount: amountSchema,
}).refine(v => v.fromMemberId !== v.toMemberId, "Người trả và người nhận phải khác nhau.");
export const roleSchema = z.strictObject({ role: z.enum(["EDITOR", "VIEWER"]) });
export const invitationSchema = roleSchema.extend({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Địa chỉ email không hợp lệ.")),
});
export const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const acceptSchema = z.strictObject({ token: tokenSchema });
export const shareSchema = z.strictObject({
  access: z.enum(["PRIVATE", "PUBLIC"]).optional(), regenerate: z.boolean().optional(),
}).refine(v => v.regenerate ? v.access !== "PRIVATE" : !!v.access, "Vui lòng chọn chế độ chia sẻ.");

export function pendingInvite(invite: { status: string; expiresAt: Date }, now = new Date()) {
  return invite.status === "PENDING" && invite.expiresAt > now;
}
