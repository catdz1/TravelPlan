import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "@/components/ui/Modal";
import { FormActions, FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { activityCategories, categoryTheme } from "@/lib/category-theme";
import { useTripMutations } from "@/hooks/useTripMutations";
import { useUiStore } from "@/store/useUiStore";
import type { Activity, Day } from "@/types/travel";

const schema = z.object({
  title: z.string().trim().min(1, "Nhập tên hoạt động."),
  category: z.enum(activityCategories),
  start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ từ 00:00 đến 23:59."),
  duration_minutes: z.int("Nhập số phút nguyên.").positive("Thời lượng phải lớn hơn 0."),
  cost: z.int("Nhập số nguyên đồng.").nonnegative("Chi phí không được âm."),
  note: z.string().trim(),
});

export function CustomActivity({ day, time, close, item }: { item?: Activity; day: Day; time: string; close: () => void }) {
  const { addActivityToDay, updateActivity } = useTripMutations();
  const toast = useUiStore(s => s.toast);
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: item ?? { category: "transport", start_time: time, duration_minutes: 60, cost: 0, note: "" },
  });
  return <Modal open title={(item ? "Sửa hoạt động · Ngày " : "Thêm hoạt động tự tạo · Ngày ") + day.day_number} onClose={close}>
    <form noValidate className="space-y-4" onSubmit={handleSubmit(values => {
      if (item) {
        updateActivity.mutate({ id: item.id, patch: values }, {
          onSuccess: () => { toast("Đã cập nhật hoạt động."); close(); },
        });
        return;
      }
      addActivityToDay.mutate({ ...values, day_id: day.id, place_id: null }, {
        onSuccess: () => { toast("Đã thêm hoạt động tự tạo."); close(); },
      });
    })}>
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
      <FormActions onClose={close} pending={addActivityToDay.isPending || updateActivity.isPending} />
    </form>
  </Modal>;
}
