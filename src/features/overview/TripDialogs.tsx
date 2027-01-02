import { feedback } from "@/lib/feedback";
import { MAX_TRIP_DAYS } from "@/lib/validation/limits";
import { dayCount, tripSchema, coverSchema as safeCover } from "@/lib/validation/trip";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal, useModalSubmission } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { SafeImage } from "@/components/ui/SafeImage";
import { FormActions, FormField } from "@/components/ui/FormField";
import { useTripMutations } from "@/hooks/useTripMutations";
import { useUiStore } from "@/store/useUiStore";
import type { Trip } from "@/types/travel";

const date = z.iso.date("Ngày không hợp lệ.");
const schema = z.object({
  title: tripSchema.shape.title, destination: tripSchema.shape.destination,
  departure_city: tripSchema.shape.departureCity, transport_mode: tripSchema.shape.transportMode,
  start_date: date, end_date: date,
  total_budget: tripSchema.shape.totalBudget,
  estimated_distance_km: z.number("Nhập quãng đường.").nonnegative("Quãng đường không được âm."),
}).refine(v => v.start_date <= v.end_date, { path: ["end_date"], message: "Ngày về phải từ ngày đi trở đi." })
  .refine(v => dayCount(v.start_date, v.end_date) <= MAX_TRIP_DAYS,
    { path: ["end_date"], message: `Chuyến đi tối đa ${MAX_TRIP_DAYS} ngày.` });

const fields = [
  ["title", "Tên chuyến đi", "text"], ["destination", "Điểm đến", "text"],
  ["departure_city", "Nơi khởi hành", "text"], ["transport_mode", "Phương tiện", "text"],
  ["start_date", "Ngày đi", "date"], ["end_date", "Ngày về", "date"],
  ["total_budget", "Ngân sách (đ)", "number"], ["estimated_distance_km", "Quãng đường (km)", "number"],
] as const;

type Props = { trip: Trip; onClose: () => void };

function useSaveTrip(onClose: () => void) {
  const submission = useModalSubmission();
  const { updateTrip } = useTripMutations();
  const toast = useUiStore(s => s.toast);
  function save(patch: Parameters<typeof updateTrip.mutate>[0]) {
    updateTrip.mutate(patch, { ...submission.start(), onSuccess: () => {
      toast("Đã cập nhật chuyến đi.");
      onClose();
    } });
  }
  return { save, pending: submission.busy, error: updateTrip.error };
}

export function TripDialog({ trip, onClose }: Props) {
  const { save, pending, error } = useSaveTrip(onClose);
  const { register, handleSubmit, formState: { errors, dirtyFields, isDirty } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema), defaultValues: trip,
  });
  return <Modal open busy={pending} title="Chỉnh sửa chuyến đi" onClose={onClose}>
    <form noValidate onSubmit={handleSubmit(values => {
      const patch = Object.fromEntries(fields.filter(([key]) => dirtyFields[key]).map(([key]) => [key, values[key]]));
      if (Object.keys(patch).length) save(patch);
      else onClose();
    })} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        {fields.map(([key, label, type]) => <FormField key={key} label={label} error={errors[key]?.message}>
          <Input type={type} step={key === "estimated_distance_km" ? "any" : undefined}
            {...register(key, { valueAsNumber: type === "number" })} />
        </FormField>)}
      </div>
      <p className="text-xs text-muted">Lịch trình dịch theo ngày đi. Chỉ có thể cắt ngày cuối chưa có hoạt động.</p>
      {!pending && isDirty && <p role="status" className="text-xs text-amber">Bản nháp chưa lưu</p>}
      {error && <p role="alert" className="text-danger">{feedback(error).message} <button type="submit" className="underline">Thử lại</button></p>}
      <FormActions pending={pending} />
    </form>
  </Modal>;
}

const presets = [
  ["/images/trips/danang-cover.jpg", "Đà Nẵng"],
  ["/images/trips/hoi-an.jpg", "Sông Hoài"],
  ["/images/trips/heritage.jpg", "Phố cổ"],
];
export function CoverDialog({ trip, onClose }: Props) {
  const { save, pending, error } = useSaveTrip(onClose);
  const { control, register, setValue, handleSubmit, formState: { errors, isDirty } } = useForm({
    resolver: zodResolver(z.object({ cover_image_url: safeCover })), defaultValues: { cover_image_url: trip.cover_image_url },
  });
  const src = safeCover.safeParse(useWatch({ control, name: "cover_image_url" })).data;
  return <Modal open busy={pending} title="Đổi ảnh bìa" onClose={onClose}>
    <form className="space-y-4" onSubmit={handleSubmit(save)}>
      <SafeImage src={src} alt="Xem trước ảnh bìa" className="h-40 rounded-xl" />
      <div className="grid grid-cols-3 gap-3">
        {presets.map(([url, label]) => <button type="button" key={url} aria-pressed={src === url}
          className="rounded-lg aria-pressed:ring-2 aria-pressed:ring-primary"
          onClick={() => setValue("cover_image_url", url, { shouldValidate: true, shouldDirty: true })}>
          <SafeImage src={url} alt={label} className="h-16 rounded-lg" />
        </button>)}
      </div>
      <FormField label="Liên kết ảnh bìa" error={errors.cover_image_url?.message}>
        <Input {...register("cover_image_url")} placeholder="Dán liên kết ảnh…" />
      </FormField>
      {!pending && isDirty && <p role="status" className="text-xs text-amber">Bản nháp chưa lưu</p>}
      {error && <p role="alert" className="text-danger">{feedback(error).message} <button type="submit" className="underline">Thử lại</button></p>}
      <FormActions pending={pending} />
    </form>
  </Modal>;
}
