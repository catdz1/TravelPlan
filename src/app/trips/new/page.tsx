"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { api, type Template } from "@/services/api";
import { tripSchema, slug, covers, shiftDay } from "@/lib/validation/trip";
import { useAuth } from "@/components/providers/AuthProvider";
import { useTemplate } from "@/hooks/useAccount";
import { Loading } from "@/components/layout/Screen";
import { Failure } from "@/components/layout/RequireUser";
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

function TripForm({ source }: { source?: Template }) {
  const { user } = useAuth();
  const params = useSearchParams();
  const router = useRouter();
  const client = useQueryClient();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const start = params.get("start") || today;
  const { register, setValue, handleSubmit, control, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(tripSchema), defaultValues: {
      title: source?.title ?? "", destination: source?.destination ?? params.get("destination") ?? "",
      departureCity: source?.departureCity ?? "", transportMode: source?.transportMode ?? "",
      totalBudget: source?.totalBudget ?? 0, estimatedDistanceKm: source?.estimatedDistanceKm ?? 0,
      startDate: start, endDate: source && Number.isFinite(Date.parse(start)) ? shiftDay(start, source.days.length - 1) : params.get("end") || start,
      coverImageUrl: source?.coverImageUrl ?? covers[0],
    },
  });
  const cover = useWatch({ control, name: "coverImageUrl" });
  const create = useMutation({
    mutationFn: (v: Values) => api<{ id: string }>("trips", "POST", { ...v, templateSlug: source?.slug }),
    onSuccess: async ({ id }) => {
      await client.invalidateQueries({ queryKey: ["trips"] });
      const cart = params.get("cart");
      router.replace("/trips/" + id + "/overview" + (cart ? "?cart=" + encodeURIComponent(cart) : ""));
    },
  });
  return <form onSubmit={handleSubmit(v => create.mutate(v))} className="space-y-5" noValidate>
    <div className="grid grid-cols-2 gap-4">{fields.map(([key,label,type]) =>
      <FormField key={key} label={label} error={errors[key]?.message}>
        <Input type={type} readOnly={key === "endDate" && !!source} step={key === "estimatedDistanceKm" ? "any" : undefined}
          {...register(key, { valueAsNumber: type === "number", onChange: e => {
            if (source && key === "startDate" && e.target.value) setValue("endDate", shiftDay(e.target.value, source.days.length - 1));
          } })}/>
      </FormField>)}</div>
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
  const query = useSearchParams();
  const [copy, setCopy] = useState(query.get("template") === slug);
  const { data, error } = useTemplate(copy ? slug : "");
  return <div className="mx-auto max-w-3xl py-8"><Card className="space-y-6 p-7">
    <h1 className="text-2xl font-bold">Tạo chuyến đi</h1>
    <div className="flex gap-3">{["Tạo trống", "Nhân bản mẫu Đà Nẵng – Hội An"].map((label, i) =>
      <button key={label} onClick={() => setCopy(!!i)} aria-pressed={copy === !!i}
        className="secondary-link aria-pressed:border-primary aria-pressed:bg-primary-soft">{label}</button>)}</div>
    {copy && error ? <Failure message={error.message}/> : copy && !data ? <Loading/> : <TripForm key={String(copy)} source={copy ? data : undefined}/>}
  </Card></div>;
}
