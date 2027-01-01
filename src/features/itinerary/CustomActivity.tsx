import { useReloadTrip, useWorkspace } from "@/components/layout/Workspace";
import { MAX_ACTIVITY_TITLE, MAX_NOTE_LENGTH, MAX_VND } from "@/lib/validation/limits";
import { useCreateRetry } from "@/hooks/useCreateRetry";
import { useUiStore } from "@/store/useUiStore";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "@/components/ui/Modal";
import { FormActions, FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { activityCategories, categoryTheme } from "@/lib/category-theme";
import type { Activity, Day } from "@/types/travel";

const schema = z.object({
  title: z.string().trim().min(1, "Nhập tên hoạt động.").max(MAX_ACTIVITY_TITLE, `Tên tối đa ${MAX_ACTIVITY_TITLE} ký tự.`),
  category: z.enum(activityCategories),
  start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ từ 00:00 đến 23:59."),
  duration_minutes: z.int("Nhập số phút nguyên.").positive("Thời lượng phải lớn hơn 0.").max(1440, "Tối đa 1440 phút."),
  cost: z.int("Nhập số nguyên đồng.").nonnegative("Chi phí không được âm.").max(MAX_VND, "Chi phí quá lớn."),
  note: z.string().trim().max(MAX_NOTE_LENGTH, `Ghi chú tối đa ${MAX_NOTE_LENGTH} ký tự.`),
});

type Values = z.infer<typeof schema>;
type NewActivity = Values & { day_id: string; place_id: null };

export function CustomActivity({ create, day, time, close, item, submit, saving, failure, retry }: {
  retry?: () => void; saving?: boolean; failure?: string;
  item?: Activity; day: Day; time: string; close: () => void;
  submit?: (values: Values) => void;
  create?: (body: NewActivity & { requestId: string }) => Promise<unknown>;
}) {
  const { register, control, handleSubmit, formState: { errors, isSubmitting, isDirty } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: item ?? { category: "transport", start_time: time, duration_minutes: 60, cost: 0, note: "" },
  });
  const reload = useReloadTrip();
  const { data } = useWorkspace();
  const latest = item && data?.activities.find(a => a.id === item.id);
  const toast = useUiStore(s => s.toast);
  const values = useWatch({ control });
  const payload = (v: Values) => ({ ...v, day_id: day.id, place_id: null });
  const creation = useCreateRetry<NewActivity, unknown>(body => create!(body), () => {
    const parsed = schema.safeParse(values);
    return parsed.success ? payload(parsed.data) : undefined;
  }, (_, __, unchanged) => {
    toast(unchanged ? "Đã thêm hoạt động tự tạo." : "Đã thêm hoạt động cũ. Bản chỉnh sửa chưa được gửi.");
    if (unchanged) close();
  });
  const busy = creation.busy || isSubmitting || !!saving;
  function dismiss() {
    if (!creation.busy && (!creation.pending || window.confirm("Chưa rõ hoạt động đã được thêm chưa. Bỏ theo dõi và đóng?"))) close();
  }
  return <Modal open busy={busy} title={(item ? "Sửa hoạt động · Ngày " : "Thêm hoạt động tự tạo · Ngày ") + day.day_number} onClose={dismiss}>
    <form noValidate className="space-y-4" onSubmit={handleSubmit(submit ?? (v => creation.run(payload(v))))}>
      <FormField label="Tên hoạt động" error={errors.title?.message}>
        <Input placeholder="Ví dụ: Nhận phòng khách sạn" {...register("title")} />
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField label="Hạng mục">
          <Select {...register("category")}>{activityCategories.map(key =>
            <option key={key} value={key}>{categoryTheme[key].label}</option>)}</Select>
        </FormField>
        <FormField label="Giờ bắt đầu" error={errors.start_time?.message}>
          <Input placeholder="HH:mm" {...register("start_time")} />
        </FormField>
        <FormField label="Thời lượng (phút)" error={errors.duration_minutes?.message}>
          <Input type="number" {...register("duration_minutes", { valueAsNumber: true })} />
        </FormField>
        <FormField label="Chi phí dự kiến (đ)" error={errors.cost?.message}>
          <Input type="number" {...register("cost", { valueAsNumber: true })} />
        </FormField>
      </div>
      <FormField label="Ghi chú" error={errors.note?.message}><Input {...register("note")} /></FormField>
      {isDirty && !busy && <p role="status" className="text-xs text-amber">Bản nháp chưa lưu</p>}
      {failure && latest && latest.version !== item?.version && <p className="wrap-anywhere">Bản máy chủ · {latest.title} · {latest.start_time}. Bản nháp vẫn ở trên.</p>}
      {failure && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">
        <span>{failure}</span>
        <button type="button" className="shrink-0 font-bold underline" onClick={retry}>Thử lại</button>
        <button type="button" className="shrink-0 font-bold underline" onClick={reload}>Tải lại</button>
      </div>}
      {creation.feedback}
      <FormActions pending={busy || !!failure} />
    </form>
  </Modal>;
}
