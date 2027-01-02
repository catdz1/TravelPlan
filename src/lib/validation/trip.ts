import { MAX_ACTIVITIES_PER_DAY, MAX_ACTIVITY_TITLE, MAX_CHECKLIST_LENGTH, MAX_NOTE_LENGTH, MAX_TRIP_DAYS, MAX_VND } from "./limits";
import { z } from "zod";

export const dbDate = (iso: string) => new Date(iso + "T00:00:00.000Z");
export const isoDay = (date: Date) => date.toISOString().slice(0, 10);
export const dayCount = (start: string, end: string) => (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
export const shiftDay = (start: string, offset: number) => isoDay(new Date(dbDate(start).getTime() + offset * 86400000));
export const covers = ["/images/trips/danang-cover.jpg", "/images/trips/hoi-an.jpg", "/images/trips/heritage.jpg"];
export const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/, "Mã không hợp lệ.");
const text = (max: number) => z.string().trim().min(1, "Vui lòng nhập thông tin.").max(max, "Nội dung quá dài.");
const money = z.int("Nhập số nguyên đồng.").min(0, "Số tiền không được âm.").max(MAX_VND, "Số tiền quá lớn.");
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
  return count >= 1 && count <= MAX_TRIP_DAYS;
}
const range = { path: ["endDate"], message: `Ngày về phải từ ngày đi trở đi và chuyến đi tối đa ${MAX_TRIP_DAYS} ngày.` };
export const tripSchema = fields.refine(dates, range);
const nonempty = (obj: object) => Object.keys(obj).length > 0;
export const patchTrip = fields.partial().refine(nonempty, "Thiếu nội dung thay đổi.").refine(dates, range);
export const placeSlug = z.string().max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const createTrip = fields.partial().extend({ requestId: z.uuid(), place: placeSlug.optional() }).required({ title: true, destination: true, startDate: true, endDate: true })
  .refine(dates, range);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Giờ phải có dạng HH:mm.");
const activity = z.strictObject({
  title: text(MAX_ACTIVITY_TITLE), placeId: idSchema.nullable().optional(), startTime: time,
  durationMinutes: z.int().min(1).max(1440), cost: money.default(0), note: z.string().max(MAX_NOTE_LENGTH).default(""),
  category: z.enum(["ACCOMMODATION", "FOOD", "TRANSPORT", "SIGHTSEEING", "SHOPPING"]),
});
export const activityFields = activity.extend({ dayId: idSchema });
export const addActivity = activityFields.extend({ beforeActivityId: idSchema.optional(), requestId: z.uuid() });
export const expectedVersion = z.int().positive().max(2147483646);
export const deleteVersion = z.strictObject({ expectedVersion: z.int().positive().max(2147483647) });
const activityChanges = activity.extend({ cost: money, note: z.string().max(MAX_NOTE_LENGTH) }).partial()
  .extend({ expectedVersion });
export const moveActivity = activityChanges.extend({ dayId: idSchema });
export const patchActivity = activityChanges.refine(v => Object.keys(v).length > 1, "Chưa có thay đổi.");
const ids = (max: number) => z.array(idSchema).min(1).max(max).refine(v => new Set(v).size === v.length, "Danh sách bị trùng.");
export const batch = z.strictObject({ requestId: z.uuid(), dayId: idSchema, placeIds: ids(MAX_ACTIVITIES_PER_DAY), startTime: time.optional() });
export const reorder = z.strictObject({ dayId: idSchema, expectedDayVersion: expectedVersion, ids: ids(MAX_ACTIVITIES_PER_DAY) });
export const noteSchema = z.strictObject({ content: text(MAX_NOTE_LENGTH) });
export const checklistSchema = z.strictObject({ label: text(MAX_CHECKLIST_LENGTH), isChecked: z.boolean().optional() });
export const createNote = noteSchema.extend({ requestId: z.uuid() });
export const createChecklistItem = checklistSchema.extend({ requestId: z.uuid(), isChecked: z.boolean().default(false) });
export const patchNote = noteSchema.extend({ expectedVersion });
export const patchItem = checklistSchema.partial().extend({ expectedVersion })
  .refine(v => v.label !== undefined || v.isChecked !== undefined, "Chưa có thay đổi.");
const priceBound = z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0).max(MAX_VND));
const coordinate = z.string().regex(/^-?\d+(?:\.\d+)?$/).transform(Number).pipe(z.number());
export const catalogQuery = z.strictObject({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(24),
  slug: placeSlug.optional(),
  ids: z.string().max(8050).transform(value => value.split(",")).pipe(ids(50)).optional(),
  pageInfo: z.literal("1").optional(),
  saved: z.literal("1").optional(),
  expenseCategory: activity.shape.category.optional(),
  price: z.string().regex(/^[0-5]$/).transform(Number).optional(),
  minPrice: priceBound.optional(), maxPrice: priceBound.optional(),
  lat: coordinate.optional(), lng: coordinate.optional(),
  q: z.string().trim().max(150).optional(), city: z.string().trim().max(100).optional(),
  category: z.string().max(50).optional(), sort: z.enum(["popular", "price", "name", "rating", "duration", "distance", ""]).optional(),
}).refine(({ price, minPrice, maxPrice }) => (minPrice == null && maxPrice == null) ||
  (!price && (minPrice ?? 0) <= (maxPrice ?? MAX_VND)), "Khoảng giá không hợp lệ.")
  .refine(({ sort, lat, lng }) => sort === "distance"
    ? lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !!(lat || lng)
    : lat == null && lng == null, "Cần tọa độ mốc hợp lệ khi sắp xếp theo khoảng cách.");
