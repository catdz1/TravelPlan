"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Map, Compass, Wallet, Users, HandCoins, ArrowRight, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SafeImage } from "@/components/ui/SafeImage";
import { api, type Template } from "@/services/api";
import { usePlaces } from "@/hooks/usePlaces";
import { covers } from "@/lib/validation/trip";
import { formatCurrency } from "@/lib/format";

const features = [
  [CalendarDays, "Lập lịch trình", "Sắp xếp hoạt động từng ngày bằng kéo thả."],
  [Map, "Bản đồ", "Xem tuyến đường và thời gian di chuyển dự kiến."],
  [Compass, "Khám phá địa điểm", "Lọc theo sở thích và lưu địa điểm yêu thích."],
  [Wallet, "Quản lý ngân sách", "Đặt ngân sách và theo dõi dự toán. Ghi chi tiêu trong bản dùng thử."],
  [HandCoins, "Chia tiền nhóm", "Thử tính số tiền cần hoàn trả trong chuyến mẫu."],
  [Users, "Cộng tác", "Trải nghiệm phân quyền và mời thành viên trong bản dùng thử."],
] as const;

export default function Home() {
  const [q, setQ] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const places = usePlaces();
  const templates = useQuery({ queryKey: ["templates"], queryFn: () => api<Template[]>("templates"), retry: false });
  const params = new URLSearchParams({ destination: q, start, end });
  return <div className="site space-y-14! pb-16! [&_h2]:mb-5 [&_h2]:text-2xl [&_h2]:font-bold">
    <section className="relative isolate mb-24! flex min-h-[420px] flex-col justify-center px-14 pb-10">
      <SafeImage alt="Đà Nẵng" src={covers[0]} className="absolute! inset-0 -z-20 rounded-2xl"/>
      <div className="absolute inset-0 -z-10 rounded-2xl bg-linear-to-r from-text/85 via-text/45 to-transparent"/>
      <div className="max-w-2xl space-y-5 text-card">
        <h1 className="text-5xl leading-tight font-bold tracking-tight text-balance">Lên kế hoạch cho những chuyến đi đáng nhớ</h1>
        <p className="max-w-lg text-base leading-7">Tìm điểm đến, sắp xếp lịch trình và dự tính chi phí cho từng ngày, từ lúc khởi hành đến khi trở về.</p>
        <Link className="secondary-link py-3!" href={"/trips/new?" + params}>Lên kế hoạch miễn phí <ArrowRight size={17}/></Link>
      </div>
      <form action="/explore" className="absolute inset-x-10 -bottom-12 grid grid-cols-[2fr_1fr_1fr_auto] items-end gap-4 rounded-2xl border border-border bg-card p-5 shadow-sm [&_label]:grid [&_label]:gap-2 [&_label]:text-xs [&_label]:font-semibold [&_input]:h-11 [&_input]:text-sm [&_input]:font-normal">
        <label>Điểm đến<Input name="q" value={q} onChange={e => setQ(e.target.value)} placeholder="Đà Nẵng hoặc Hội An"/></label>
        <label>Ngày đi<Input type="date" name="start" value={start} onChange={e => setStart(e.target.value)}/></label>
        <label>Ngày về<Input type="date" name="end" min={start} value={end} onChange={e => setEnd(e.target.value)}/></label>
        <Button type="submit" className="h-11"><Search size={17}/>Khám phá</Button>
      </form>
    </section>
    <section><h2>Điểm đến nổi bật</h2>
      {places.error && <p role="alert">{places.error.message}</p>}
      <div className="grid grid-cols-2 gap-6">{["Đà Nẵng", "Hội An"].map((city, i) => {
        const count = places.data?.filter(p => p.city === city).length;
        return count ? <Link key={city} href={"/explore?city=" + encodeURIComponent(city)} className="relative isolate flex h-56 items-end justify-between rounded-2xl p-6 text-card">
          <SafeImage src={covers[i]} alt={city} className="absolute! inset-0 -z-20 rounded-2xl"/>
          <div className="absolute inset-0 -z-10 rounded-2xl bg-linear-to-t from-text/85 to-transparent"/>
          <div><h3 className="mb-1 text-2xl font-bold">{city}</h3>{count} địa điểm</div><ArrowRight size={20}/>
        </Link> : null;
      })}</div>
    </section>
    <section><h2>Tính năng chính</h2><div className="grid grid-cols-3 gap-4">
      {features.map(([Icon,title,description]) => <Card key={title} className="space-y-3 p-6"><Icon size={20} className="text-primary"/>
        <h3 className="text-lg font-semibold">{title}</h3><p className="leading-6 text-muted">{description}</p></Card>)}
    </div></section>
    <section><h2>Lịch trình tham khảo</h2>
      {templates.error && <p role="alert">{templates.error.message}</p>}
      {templates.data?.map(t => <Card key={t.id} className="grid grid-cols-[2fr_3fr] overflow-hidden">
        <SafeImage src={t.coverImageUrl} alt={t.title} className="min-h-56"/>
        <div className="space-y-5 p-9"><h3 className="text-2xl font-bold">{t.title}</h3>
          <p>Dự toán hoạt động · {formatCurrency(t.days.flatMap(d => d.activities).reduce((s,a) => s + a.cost,0))}</p>
          <div className="flex gap-3"><Link className="secondary-link" href={"/templates/" + t.slug}>Xem chi tiết</Link>
            <Link className="primary-link" href={"/trips/new?template=" + t.slug}>Sử dụng lịch trình này</Link></div>
        </div>
      </Card>)}
    </section>
    <section className="rounded-2xl bg-primary-soft p-8"><h2>3 bước bắt đầu</h2>
      <ol className="grid grid-cols-3 gap-5 font-semibold text-primary">{["Chọn điểm đến và ngày đi","Tạo chuyến trống hoặc dùng mẫu","Thêm địa điểm và sắp xếp lịch"].map((v,i) =>
        <li key={v}><span className="mr-3 inline-grid size-8 place-items-center rounded-full bg-card">{i+1}</span>{v}</li>)}</ol>
    </section>
    <section><h2>Câu hỏi thường gặp</h2>
      <details className="border-b border-border py-4"><summary className="cursor-pointer font-semibold">Có thể dùng thử mà không đăng ký?</summary>
        <p className="mt-3">Có. Bản dùng thử lưu thay đổi trên trình duyệt này. Tài khoản cá nhân có không gian riêng.</p></details>
      <details className="py-4"><summary className="cursor-pointer font-semibold">Dùng mẫu có sao chép chi tiêu hay thành viên không?</summary>
        <p className="mt-3">Chỉ ngày và hoạt động được nhân bản. Chuyến mới bắt đầu với bạn là chủ chuyến.</p></details>
    </section>
  </div>;
}
