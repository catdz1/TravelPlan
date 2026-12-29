"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { api } from "@/services/api";
import { useState } from "react";
import { usePlaces } from "@/hooks/usePlaces";
import type { Place } from "@/types/travel";
import { tripSchema, covers, placeSlug } from "@/lib/validation/trip";
import { useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { FormField } from "@/components/ui/FormField";
import { SafeImage } from "@/components/ui/SafeImage";

const fields = [
  ["title", "Tên chuyến đi", "text"], ["destination", "Điểm đến", "text"], ["departureCity", "Điểm xuất phát", "text"],
  ["transportMode", "Phương tiện", "text"], ["startDate", "Ngày đi", "date"], ["endDate", "Ngày về", "date"],
  ["totalBudget", "Ngân sách dự kiến (đ)", "number"], ["estimatedDistanceKm", "Quãng đường dự kiến (km)", "number"],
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
  const cover = useWatch({ control, name: "coverImageUrl" });
  const create = useMutation({
    mutationFn: (v: Values) => api<{ id: string }>("trips", "POST", { ...v, place: include ? place?.slug : undefined }),
    onSuccess: async ({ id }) => {
      await client.invalidateQueries({ queryKey: ["trips"] });
      router.replace("/trips/" + id + "/itinerary");
    },
  });
  return <form onSubmit={handleSubmit(v => create.mutate(v))} className="space-y-5" noValidate>
    <div className="grid grid-cols-2 gap-4">{fields.map(([key,label,type]) =>
      <FormField key={key} label={label} error={errors[key]?.message}>
        <Input type={type} step={key === "estimatedDistanceKm" ? "any" : undefined}
          {...register(key, { valueAsNumber: type === "number" })}/>
      </FormField>)}</div>
    {place && <label className="flex items-center gap-3 rounded-xl bg-primary-soft p-4 font-medium text-primary">
      <input type="checkbox" className="size-4 accent-primary" checked={include} onChange={e => setInclude(e.target.checked)}/>
      Thêm {place.name} vào Ngày 1 sau khi tạo
    </label>}
    <fieldset><legend className="mb-2 font-semibold">Ảnh bìa</legend>
      <div className="grid grid-cols-3 gap-4">{covers.map((src,i) => <button key={src} type="button"
        aria-pressed={cover === src} onClick={() => setValue("coverImageUrl",src)}
        className="rounded-xl aria-pressed:ring-2 aria-pressed:ring-primary aria-pressed:ring-offset-2">
        <SafeImage className="h-24 rounded-xl" src={src} alt={["Đà Nẵng","Sông Hoài","Phố cổ"][i]}/></button>)}</div>
    </fieldset>
    {!user?.emailVerifiedAt && <p className="rounded-lg bg-amber-soft p-3 text-amber">Hãy xác minh email trước khi tạo chuyến. Bạn có thể gửi lại liên kết từ menu tài khoản.</p>}
    {create.error && <p role="alert" className="text-danger">{create.error.message}</p>}
    <Button type="submit" disabled={create.isPending}>Tạo chuyến đi</Button>
  </form>;
}

export default function Page() {
  const raw = useSearchParams().get("place");
  const slug = placeSlug.safeParse(raw).data;
  const { data, isLoading } = usePlaces({ slug }, !!slug);
  const place = slug ? data?.find(p => p.slug === slug) : undefined;
  return <div className="mx-auto max-w-3xl py-8"><Card className="space-y-6 p-7">
    <h1 className="text-2xl font-bold">Tạo chuyến đi</h1>
    {isLoading ? <p role="status">Đang tải địa điểm…</p> : <TripForm key={slug} place={place}/>}
  </Card></div>;
}
