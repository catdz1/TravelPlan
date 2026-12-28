import { useWorkspace } from "@/components/layout/Workspace";
import { coverSchema as safeCover } from "@/lib/validation/trip";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { SafeImage } from "@/components/ui/SafeImage";
import { FormActions, FormField } from "@/components/ui/FormField";
import { useTripMutations } from "@/hooks/useTripMutations";
import { useUiStore } from "@/store/useUiStore";
import type { Trip } from "@/types/travel";

const required = z.string().trim().min(1, "Vui lòng điền thông tin.");
const date = z.iso.date("Ngày không hợp lệ.");
const schema = z.object({
  title: required, destination: required, departure_city: required, transport_mode: required,
  start_date: date, end_date: date,
  total_budget: z.int("Nhập số nguyên đồng.").positive("Ngân sách phải lớn hơn 0."),
  estimated_distance_km: z.number("Nhập quãng đường.").nonnegative("Quãng đường không được âm."),
}).refine(v => v.start_date <= v.end_date, { path: ["end_date"], message: "Ngày về phải từ ngày đi trở đi." });

const fields = [
  ["title", "Tên chuyến đi", "text"], ["destination", "Điểm đến", "text"],
  ["departure_city", "Nơi khởi hành", "text"], ["transport_mode", "Phương tiện", "text"],
  ["start_date", "Ngày đi", "date"], ["end_date", "Ngày về", "date"],
  ["total_budget", "Ngân sách (đ)", "number"], ["estimated_distance_km", "Quãng đường (km)", "number"],
] as const;

type Props = { trip: Trip; onClose: () => void };

function useSaveTrip(onClose: () => void) {
  const { updateTrip } = useTripMutations();
  const toast = useUiStore(s => s.toast);
  function save(patch: Parameters<typeof updateTrip.mutate>[0]) {
    updateTrip.mutate(patch, { onSuccess: () => {
      toast("Đã cập nhật chuyến đi.");
      onClose();
    } });
  }
  return { save, pending: updateTrip.isPending };
}

export function TripDialog({ trip, onClose }: Props) {
  const { save, pending } = useSaveTrip(onClose);
  const { demo } = useWorkspace();
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema), defaultValues: trip,
  });
  return <Modal open title="Chỉnh sửa chuyến đi" onClose={onClose}>
    <form noValidate onSubmit={handleSubmit(save)} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        {fields.map(([key, label, type]) => <FormField key={key} label={label} error={errors[key]?.message}>
          <Input type={type} step={key === "estimated_distance_km" ? "any" : undefined}
            {...register(key, { valueAsNumber: type === "number" })} />
        </FormField>)}
      </div>
      <p className="text-xs text-muted">{demo ? "Thay đổi ngày chuyến đi sẽ giữ nguyên ngày của các hoạt động và khoản chi hiện có." : "Lịch trình dịch theo ngày đi. Chỉ có thể cắt ngày cuối chưa có hoạt động."}</p>
      <FormActions onClose={onClose} pending={pending} />
    </form>
  </Modal>;
}

const presets = [
  ["/images/trips/danang-cover.jpg", "Đà Nẵng"],
  ["/images/trips/hoi-an.jpg", "Sông Hoài"],
  ["/images/trips/heritage.jpg", "Phố cổ"],
];
const cover = z.string().trim().refine(src => presets.some(([url]) => url === src) ||
  z.url({ protocol: /^https?$/ }).safeParse(src).success, "Chọn ảnh có sẵn hoặc nhập liên kết HTTP hoặc HTTPS hợp lệ.");
const coverSchema = z.object({ cover_image_url: cover });

export function CoverDialog({ trip, onClose }: Props) {
  const { save, pending } = useSaveTrip(onClose);
  const { demo } = useWorkspace();
  const { control, register, setValue, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(demo ? coverSchema : z.object({ cover_image_url: safeCover })), defaultValues: { cover_image_url: trip.cover_image_url },
  });
  const src = cover.safeParse(useWatch({ control, name: "cover_image_url" })).data;
  return <Modal open title="Đổi ảnh bìa" onClose={onClose}>
    <form className="space-y-4" onSubmit={handleSubmit(save)}>
      <SafeImage src={src} alt="Xem trước ảnh bìa" className="h-40 rounded-xl" />
      <div className="grid grid-cols-3 gap-3">
        {presets.map(([url, label]) => <button type="button" key={url} aria-pressed={src === url}
          className="rounded-lg aria-pressed:ring-2 aria-pressed:ring-primary"
          onClick={() => setValue("cover_image_url", url, { shouldValidate: true })}>
          <SafeImage src={url} alt={label} className="h-16 rounded-lg" />
        </button>)}
      </div>
      <FormField label="Liên kết ảnh bìa" error={errors.cover_image_url?.message}>
        <Input {...register("cover_image_url")} placeholder="Dán liên kết ảnh…" />
      </FormField>
      <FormActions pending={pending} onClose={onClose} />
    </form>
  </Modal>;
}
