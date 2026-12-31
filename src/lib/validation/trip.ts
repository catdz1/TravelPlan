import { z } from "zod";

export const dbDate = (iso: string) => new Date(iso + "T00:00:00.000Z");
export const isoDay = (date: Date) => date.toISOString().slice(0, 10);
export const dayCount = (start: string, end: string) => (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
export const shiftDay = (start: string, offset: number) => isoDay(new Date(dbDate(start).getTime() + offset * 86400000));
export const covers = ["/images/trips/danang-cover.jpg", "/images/trips/hoi-an.jpg", "/images/trips/heritage.jpg"];
export const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/, "Mã không hợp lệ.");
const text = (max: number) => z.string().trim().min(1, "Vui lòng nhập thông tin.").max(max, "Nội dung quá dài.");
const money = z.int("Nhập số nguyên đồng.").min(0, "Số tiền không được âm.").max(2147483647, "Số tiền quá lớn.");
const date = z.iso.date("Ngày không hợp lệ.").refine(v => v >= "0001-01-01", "Ngày không hợp lệ.");
export const coverSchema = z.string().max(2048).refine(value =>
  /^\/images\/(?:[\w-]+\/)*[\w-]+\.[\w]+$/.test(value) ||
  (/^https:\/\/[^/\\\s]/.test(value) && z.url({ protocol: /^https$/ }).safeParse(value).success),
  "Chỉ chấp nhận ảnh trong /images/ hoặc liên kết HTTPS hợp lệ.");

const fields = z.strictObject({
  title: text(160), destination: text(160), departureCity: text(160), transportMode: text(120),
  startDate: date, endDate: date, totalBudget: money, coverImageUrl: coverSchema,
  estimatedDistanceKm: z.number().min(0, "Quãng đường không được âm.").max(1000000),
});
function dates(v: { startDate?: string; endDate?: string }) {
  if (!v.startDate || !v.endDate) return true;
  const count = dayCount(v.startDate, v.endDate);
  return count >= 1 && count <= 30;
}
const range = { path: ["endDate"], message: "Ngày về phải từ ngày đi trở đi và chuyến đi tối đa 30 ngày." };
export const tripSchema = fields.refine(dates, range);
const nonempty = (obj: object) => Object.keys(obj).length > 0;
export const patchTrip = fields.partial().refine(nonempty, "Thiếu nội dung thay đổi.").refine(dates, range);
export const placeSlug = z.string().max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const createTrip = fields.partial().extend({ requestId: z.uuid(), place: placeSlug.optional() }).required({ title: true, destination: true, startDate: true, endDate: true })
  .refine(dates, range);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ phải có dạng HH:mm.");
const activity = z.strictObject({
  title: text(200), placeId: idSchema.nullable().optional(), startTime: time,
  durationMinutes: z.int().min(1).max(1440), cost: money.default(0), note: z.string().max(4000).default(""),
  category: z.enum(["ACCOMMODATION", "FOOD", "TRANSPORT", "SIGHTSEEING", "SHOPPING"]),
});
export const activityFields = activity.extend({ dayId: idSchema });
export const addActivity = activityFields.extend({ beforeActivityId: idSchema.optional(), requestId: z.uuid() });
export const expectedVersion = z.int().positive().max(2147483646);
export const deleteVersion = z.strictObject({ expectedVersion: z.int().positive().max(2147483647) });
const activityChanges = activity.extend({ cost: money, note: z.string().max(4000) }).partial()
  .extend({ expectedVersion });
export const moveActivity = activityChanges.extend({ dayId: idSchema });
export const patchActivity = activityChanges.refine(v => Object.keys(v).length > 1, "Chưa có thay đổi.");
const ids = z.array(idSchema).min(1).max(500).refine(v => new Set(v).size === v.length, "Danh sách bị trùng.");
export const batch = z.strictObject({ requestId: z.uuid(), dayId: idSchema, placeIds: ids, startTime: time.optional() });
export const reorder = z.strictObject({ dayId: idSchema, expectedDayVersion: expectedVersion, ids });
export const noteSchema = z.strictObject({ content: text(4000) });
export const checklistSchema = z.strictObject({ label: text(250), isChecked: z.boolean().optional() });
export const patchNote = noteSchema.extend({ expectedVersion });
export const patchItem = checklistSchema.partial().extend({ expectedVersion })
  .refine(v => v.label !== undefined || v.isChecked !== undefined, "Chưa có thay đổi.");
export const catalogQuery = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(24),
  slug: placeSlug.optional(),
  ids: z.string().max(8050).transform(value => value.split(",")).pipe(ids.max(50)).optional(),
  pageInfo: z.literal("1").optional(),
  saved: z.literal("1").optional(),
  expenseCategory: activity.shape.category.optional(),
  price: z.coerce.number().int().min(0).max(4).optional(),
  q: z.string().trim().max(150).optional(), city: z.string().trim().max(100).optional(),
  category: z.string().max(50).optional(), sort: z.enum(["popular", "price", "name", "rating", "duration", ""]).optional(),
});
