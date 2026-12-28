"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useTemplate } from "@/hooks/useAccount";
import { Card } from "@/components/ui/Card";
import { SafeImage } from "@/components/ui/SafeImage";
import { Loading } from "@/components/layout/Screen";
import { formatCurrency, formatDuration, formatDate } from "@/lib/format";

export default function Page() {
  const { slug } = useParams<{ slug: string }>();
  const { data, error } = useTemplate(slug);
  if (error) return <p role="alert" className="site">{error.message}</p>;
  if (!data) return <Loading/>;
  const activities = data.days.flatMap(d => d.activities);
  return <div className="site max-w-5xl!">
    <SafeImage src={data.coverImageUrl} alt={data.destination} className="h-64 rounded-2xl"/>
    <div className="flex items-center justify-between">
      <div><h1 className="text-[28px] font-bold">{data.title}</h1>
        <p className="mt-3">{activities.length} hoạt động · Tổng dự toán {formatCurrency(activities.reduce((s,a) => s + a.cost, 0))}</p></div>
      <Link className="primary-link" href={"/trips/new?template=" + data.slug}>Sử dụng lịch trình này</Link>
    </div>
    {data.days.map(d => <Card key={d.dayNumber} className="divide-y divide-border px-6">
      <h2 className="py-4 text-lg font-semibold">Ngày {d.dayNumber} · {formatDate(d.date)} · {d.title}</h2>
      {d.activities.map(a => <div className="grid grid-cols-[60px_1fr_130px_130px] gap-4 py-4" key={a.orderIndex}>
        <strong>{a.startTime}</strong>{a.placeId ? <Link className="text-primary hover:underline" href={"/places/" + a.placeId}>{a.title}</Link> : <span>{a.title}</span>}
        <span>{formatDuration(a.durationMinutes)}</span><span className="text-right">{formatCurrency(a.cost)}</span>
      </div>)}
    </Card>)}
  </div>;
}
