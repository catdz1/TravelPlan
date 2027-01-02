import { feedback } from "@/lib/feedback";
import { MAX_ACTIVITIES_PER_DAY, MAX_VND, activityLimitMessage } from "@/lib/validation/limits";
import { useCreateRetry } from "@/hooks/useCreateRetry";
import { useWorkspace } from "@/components/layout/Workspace";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, CalendarDays, Heart, Plus, Share2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FormField } from "@/components/ui/FormField";
import { useTripMutations } from "@/hooks/useTripMutations";
import { useUiStore } from "@/store/useUiStore";
import { acceptedMembers } from "@/lib/selectors";
import { toActivityCategory } from "@/lib/category-theme";
import { haversineKm } from "@/lib/geo";
import { formatDistance } from "@/lib/format";
import type { Place, TravelState } from "@/types/travel";
import { DaySelect, useDay } from "./DaySelect";
import { PlaceImage } from "./PlaceImage";
import { useFavorites } from "./useFavorites";
import { copyLink } from "../copyLink";

const schema = z.object({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Nhập giờ từ 00:00 đến 23:59."),
  cost: z.int("Nhập số nguyên đồng.").nonnegative("Chi phí không được âm.").max(MAX_VND, "Chi phí quá lớn."),
});

export function Booking({ place, data, nearby }: { place: Place; data: TravelState; nearby: Place[] }) {
  const { viewer, placeUrl } = useWorkspace();
  const { favorite, toggle, pending, error } = useFavorites(place.id);
  const toast = useUiStore(s => s.toast);
  const { addActivityToDay } = useTripMutations();
  const day = useDay(data.days);
  const count = acceptedMembers(data.members).length;
  const { register, control, handleSubmit, formState: { errors } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema), defaultValues: { time: "08:00", cost: place.ticket_price == null ? undefined : place.ticket_price * count },
  });
  const payload = ({ time, cost }: z.infer<typeof schema>) => ({
    day_id: day.id, place_id: place.id, start_time: time, cost, title: place.name,
    category: toActivityCategory(place.expense_category), duration_minutes: place.suggested_duration_minutes, note: "",
  });
  const values = useWatch({ control });
  const retry = useCreateRetry<ReturnType<typeof payload>, unknown>(addActivityToDay.mutateAsync, () => {
    const parsed = schema.safeParse(values);
    return parsed.success ? payload(parsed.data) : undefined;
  }, (_, sent) => {
    const number = data.days.find(d => d.id === sent.day_id)?.day_number;
    toast("Đã thêm " + sent.title + (number ? " vào Ngày " + number : "") + ".", "itinerary");
  });
  async function share() {
    const ok = await copyLink(window.location.origin + "/places/" + place.id);
    toast(ok ? "Đã sao chép liên kết địa điểm." : "Hãy sao chép liên kết trên thanh địa chỉ.", ok ? "info" : "error");
  }
  return <aside className="space-y-6 lg:sticky lg:top-20">
    <Card className="space-y-4 p-5">
      {!viewer && <><h2 className="text-lg font-semibold">Thêm vào lịch trình</h2>
      <p className="flex items-center gap-2 rounded-lg bg-primary-soft p-3 text-sm font-semibold text-primary">
        <CalendarDays size={18} className="shrink-0" />{data.trip.title}
      </p>
      {!retry.pending && day && data.activities.filter(a => a.day_id === day.id).length >= MAX_ACTIVITIES_PER_DAY &&
        <p role="alert" className="text-danger">{activityLimitMessage}</p>}
      <form noValidate className="space-y-4" onSubmit={handleSubmit(values => {
        if (!retry.pending && data.activities.filter(a => a.day_id === day.id).length >= MAX_ACTIVITIES_PER_DAY)
          return toast(activityLimitMessage, "error");
        return retry.run(payload(values));
      })}>
        <div className="grid grid-cols-[3fr_2fr] gap-3">
          <DaySelect days={data.days} />
          <FormField label="Giờ bắt đầu" error={errors.time?.message}>
            <Input placeholder="HH:mm" maxLength={5} {...register("time")} />
          </FormField>
        </div>
        <FormField label="Chi phí dự kiến (đ)" error={errors.cost?.message}>
          <Input type="number" min={0} {...register("cost", { valueAsNumber: true })} />
        </FormField>
        <p className="text-xs text-muted">{place.ticket_price == null ? "Chưa cập nhật giá. Bạn có thể nhập chi phí dự kiến." : `Giá vé tham khảo cho ${count} thành viên đã tham gia.`}</p>
        {retry.feedback}
        <Button className="w-full py-3!" type="submit" disabled={!day || retry.busy}><Plus size={17} />Thêm vào lịch trình</Button>
      </form></>}
      <div className="grid grid-cols-2 gap-3 text-xs font-semibold [&>button]:flex [&>button]:items-center [&>button]:justify-center [&>button]:gap-2 [&>button]:rounded-lg [&>button]:border [&>button]:border-border [&>button]:py-3">
        <button disabled={pending} aria-pressed={favorite} onClick={() => toggle()} className="aria-pressed:text-danger"><Heart size={16} fill={favorite ? "currentColor" : "none"} />{favorite ? "Đã yêu thích" : "Lưu yêu thích"}</button>
        <button onClick={share}><Share2 size={16} />Chia sẻ</button>
      </div>
      {error && <p role="alert" className="text-danger">{feedback(error).message} <button className="underline" onClick={() => toggle()}>Thử lại</button></p>}
    </Card>
    {nearby.length > 0 && <Card className="space-y-4 p-5">
      <h2 className="text-lg font-semibold">Địa điểm lân cận</h2>
      {nearby.map(p => <Link key={p.id} href={placeUrl(p.id)} className="flex items-center gap-3 hover:text-primary">
        <PlaceImage place={p} load="near" className="size-16 shrink-0 rounded-xl" />
        <div><strong>{p.name}</strong>
          <p className="mt-1 text-xs text-muted">Cách {formatDistance(haversineKm(place, p))} đường chim bay</p>
        </div>
        <ArrowRight size={17} className="ml-auto shrink-0 text-primary" />
      </Link>)}
    </Card>}
  </aside>;
}
