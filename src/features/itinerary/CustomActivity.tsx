import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "@/components/ui/Modal";
import { FormActions, FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { activityCategories, categoryTheme } from "@/lib/category-theme";
import type { Activity, Day } from "@/types/travel";

const schema = z.object({
  title: z.string().trim().min(1, "Nhập tên hoạt động."),
  category: z.enum(activityCategories),
  start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ từ 00:00 đến 23:59."),
  duration_minutes: z.int("Nhập số phút nguyên.").positive("Thời lượng phải lớn hơn 0.").max(1440, "Tối đa 1440 phút."),
  cost: z.int("Nhập số nguyên đồng.").nonnegative("Chi phí không được âm."),
  note: z.string().trim(),
});

export function CustomActivity({ day, time, close, item, submit, saving, failure, retry }: {
  retry?: () => void; saving?: boolean; failure?: string;
  item?: Activity; day: Day; time: string; close: () => void;
  submit: (values: z.infer<typeof schema>) => void;
}) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: item ?? { category: "transport", start_time: time, duration_minutes: 60, cost: 0, note: "" },
  });
  return <Modal open title={(item ? "Sửa hoạt động · Ngày " : "Thêm hoạt động tự tạo · Ngày ") + day.day_number} onClose={close}>
    <form noValidate className="space-y-4" onSubmit={handleSubmit(submit)}>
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
      <FormField label="Ghi chú"><Input {...register("note")} /></FormField>
      {failure && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">
        <span>{failure}</span>
        <button type="button" className="shrink-0 font-bold underline" onClick={retry}>Thử lại</button>
        <button type="button" className="shrink-0 font-bold underline" onClick={() => window.location.reload()}>Tải lại</button>
      </div>}
      <FormActions onClose={close} pending={isSubmitting || !!saving || !!failure} />
    </form>
  </Modal>;
}
