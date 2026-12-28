import { z } from "zod";
import { idSchema } from "./trip";

export const amountSchema = z.int("Nhập số nguyên đồng.").positive("Số tiền phải lớn hơn 0.").max(2147483647, "Số tiền quá lớn.");
export const expenseSchema = z.strictObject({
  date: z.iso.date(), category: z.enum(["ACCOMMODATION", "FOOD", "TRANSPORT", "SIGHTSEEING", "SHOPPING"]),
  description: z.string().trim().min(1).max(500), amount: amountSchema,
  status: z.enum(["PAID", "PENDING"]).optional(),
  payerMemberId: idSchema, participantMemberIds: z.array(idSchema).min(1).transform(ids => [...new Set(ids)]),
});
export const expensePatch = expenseSchema.partial().refine(v => Object.keys(v).length > 0, "Chưa có thay đổi.");
export const transferSchema = z.strictObject({
  fromMemberId: idSchema, toMemberId: idSchema, amount: amountSchema,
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
