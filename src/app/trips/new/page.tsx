"use client";

import { useCreateRetry } from "@/hooks/useCreateRetry";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { CalendarDays, Check, ImageIcon, MapPin, Plus, Route, Wallet } from "lucide-react";
import { formatDate } from "@/lib/format";
import { api } from "@/services/api";
import { useState } from "react";
import { usePlaces } from "@/hooks/usePlaces";
import type { Place } from "@/types/travel";
import { tripSchema, covers, placeSlug } from "@/lib/validation/trip";
import { refreshTrip } from "@/lib/trip-queries";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { FormField } from "@/components/ui/FormField";
import { SafeImage } from "@/components/ui/SafeImage";
import { VerificationNotice } from "@/features/workspace/VerificationNotice";

const tripFields = [
  ["title", "Tên chuyến đi", "text", "Ví dụ: Đà Nẵng – Hội An"],
  ["destination", "Điểm đến", "text", "Thành phố hoặc khu vực"],
  ["departureCity", "Điểm xuất phát", "text", "Nơi bắt đầu hành trình"],
  ["transportMode", "Phương tiện", "text", "Ví dụ: Máy bay, ô tô"],
  ["startDate", "Ngày đi", "date"], ["endDate", "Ngày về", "date"],
] as const;

const estimateFields = [
  ["totalBudget", "Ngân sách dự kiến (đ)", "number"],
  ["estimatedDistanceKm", "Quãng đường dự kiến (km)", "number"],
] as const;
type Values = z.infer<typeof tripSchema>;

function TripForm({ place }: { place?: Place }) {
  const [include, setInclude] = useState(true);
  const { user } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const client = useQueryClient();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const start = params.get("start") || today;
  const { register, setValue, handleSubmit, control, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(tripSchema), defaultValues: {
      title: "", destination: place?.city ?? params.get("destination") ?? "",
      departureCity: "", transportMode: "",
      totalBudget: 0, estimatedDistanceKm: 0,
      startDate: start, endDate: params.get("end") || start,
      coverImageUrl: covers[0],
    },
  });
  const [cover, title, destination, departure, arrival] = useWatch({
    control, name: ["coverImageUrl", "title", "destination", "startDate", "endDate"],
  });
  const values = useWatch({ control });
  const [notice, setNotice] = useState("");
  const payload = (v: Values) => ({ ...v, place: include ? place?.slug : undefined });
  const create = useMutation({
    networkMode: "always",
    mutationFn: (v: ReturnType<typeof payload> & { requestId: string }) =>
      api<{ id: string }>("trips", "POST", v, AbortSignal.timeout(30000)),
    onSuccess: ({ id }) => refreshTrip(client, user?.id, id, "settings"),
  });
  const retry = useCreateRetry<ReturnType<typeof payload>, { id: string }>(create.mutateAsync, () => {
    const parsed = tripSchema.safeParse(values);
    return parsed.success ? payload(parsed.data) : undefined;
  }, ({ id }, _, unchanged) => {
    if (unchanged) router.replace("/trips/" + id + "/itinerary");
    else setNotice("Đã tạo chuyến đi theo yêu cầu cũ. Bản chỉnh sửa hiện tại chưa được gửi.");
  });

  function field([key, label, type, placeholder]: typeof tripFields[number] | typeof estimateFields[number]) {
    return <FormField key={key} label={label} error={errors[key]?.message}>
      <Input type={type} placeholder={placeholder} step={key === "estimatedDistanceKm" ? "any" : undefined}
        aria-invalid={!!errors[key]}
        className="h-10 w-full text-text focus:border-primary focus:ring-2 focus:ring-blue-soft focus:outline-none aria-invalid:border-danger"
        {...register(key, { valueAsNumber: type === "number" })}/>
    </FormField>;
  }

  return <form onSubmit={handleSubmit(v => {
    if (user?.emailVerifiedAt) { setNotice(""); return retry.run(payload(v)); }
  })} className="space-y-4" noValidate>
    <VerificationNotice/>
    <div className="grid items-start gap-5 lg:grid-cols-[1.55fr_1fr]">
      <Card className="min-w-0 divide-y divide-border px-5 sm:px-6">
        <fieldset className="min-w-0 py-5">
          <legend className="float-left mb-4 flex w-full items-center gap-2 text-base font-bold">
            <Route size={19} className="text-primary"/>Thông tin chuyến đi
          </legend>
          <div className="grid clear-both gap-x-5 gap-y-4 sm:grid-cols-2">
            {tripFields.map(field)}
          </div>
          {place && <label className="mt-4 flex items-center gap-3 rounded-xl bg-primary-soft p-3 font-medium text-primary">
            <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={include} onChange={e => setInclude(e.target.checked)}/>
            Thêm {place.name} vào Ngày 1 sau khi tạo
          </label>}
        </fieldset>
        <fieldset className="min-w-0 py-5">
          <legend className="float-left mb-4 flex w-full items-center gap-2 text-base font-bold">
            <Wallet size={19} className="text-primary"/>Dự trù chuyến đi
          </legend>
          <div className="grid clear-both gap-5 sm:grid-cols-2">{estimateFields.map(field)}</div>
        </fieldset>
      </Card>
      <div className="min-w-0 space-y-4">
        <Card className="p-5">
          <fieldset className="min-w-0">
            <legend className="mb-4 flex items-center gap-2 text-base font-bold">
              <ImageIcon size={19} className="text-primary"/>Ảnh bìa
            </legend>
            <div className="relative overflow-hidden rounded-xl">
              <SafeImage src={cover} alt="Xem trước ảnh bìa" className="aspect-[2.2] w-full"/>
              <div className="absolute inset-0 flex flex-col justify-end bg-linear-to-t from-midnight/90 via-midnight/25 to-transparent p-4 text-card">
                <p className="line-clamp-2 text-lg font-bold wrap-anywhere sm:text-xl">{title.trim() || "Chuyến đi của tôi"}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium">
                  {destination.trim() && <span className="flex min-w-0 items-center gap-1.5">
                    <MapPin size={15} className="shrink-0"/><span className="truncate">{destination}</span>
                  </span>}
                  {departure && arrival && <span className="flex items-center gap-1.5">
                    <CalendarDays size={15}/>{formatDate(departure)} – {formatDate(arrival)}
                  </span>}
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3">{covers.map((src, i) =>
              <button key={src} type="button" aria-pressed={cover === src} onClick={() => setValue("coverImageUrl", src)}
                className="relative rounded-lg aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2">
                <SafeImage className="aspect-[1.9] w-full rounded-lg" src={src} alt={["Đà Nẵng", "Sông Hoài", "Phố cổ"][i]}/>
                {cover === src && <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-primary text-card ring-1 ring-card">
                  <Check size={14}/>
                </span>}
              </button>)}</div>
          </fieldset>
        </Card>
        {notice && <p role="status">{notice}</p>}
        {retry.feedback}
        <Button type="submit" className="h-11 w-full" disabled={!user?.emailVerifiedAt || retry.busy}>
          <Plus size={18}/>{retry.busy ? "Đang tạo chuyến đi…" : "Tạo chuyến đi"}
        </Button>
      </div>
    </div>
  </form>;
}

export default function Page() {
  const raw = useSearchParams().get("place");
  const slug = placeSlug.safeParse(raw).data;
  const { data, isLoading } = usePlaces({ slug }, !!slug);
  const place = slug ? data?.find(p => p.slug === slug) : undefined;
  return <div className="workspace-shell space-y-4 py-5 text-navy">
    <h1 className="text-2xl font-bold">Tạo chuyến đi</h1>
    {isLoading ? <p role="status">Đang tải địa điểm…</p> : <TripForm key={slug} place={place}/>}
  </div>;
}
