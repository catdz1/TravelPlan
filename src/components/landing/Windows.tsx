import Image from "next/image";
import { ArrowRight, CheckCircle2, Compass, GripVertical, Mail, MousePointer2, Plus } from "lucide-react";
import { formatCurrency } from "@/lib/format";
import { activities, budget, costs, members, shareOf, spent } from "./illustration";
import { Avatar, Ring, RouteMap } from "./Preview";

export function Planner() {
  return <div className="landing-window p-6">
    <div className="mb-5 flex items-center gap-2 border-b border-border pb-4 text-lg font-extrabold text-primary">
      <Compass size={23}/>TravelPlan
      <span className="ml-auto text-sm font-bold text-navy">Đà Nẵng – Hội An</span>
    </div>
    <div className="grid grid-cols-[5fr_6fr] gap-4">
      <div>
        <strong>Địa điểm gợi ý</strong>
        <div className="mt-3 mb-5 flex items-center gap-2 rounded-xl border border-border p-2 text-xs font-semibold">
          <Image unoptimized alt="" src="/images/places/rung-dua-1.jpg" width={56} height={44} className="h-11 rounded-lg object-cover"/>
          Rừng dừa Bảy Mẫu <Plus className="ml-auto text-primary" size={18}/>
        </div>
        <strong>Lịch trình · Ngày 1</strong>
        <div className="mt-3 space-y-2">
          {activities.map(([time, name, src], i) =>
            <div key={name} className={"flex items-center gap-2 rounded-lg border bg-white p-2 text-xs font-semibold " +
              (i === 1 ? "relative z-10 translate-x-6 -rotate-3 border-primary shadow-xl" : "border-border")}>
              <GripVertical size={14} className="text-ink/50"/>{time}
              <Image unoptimized alt="" width={48} height={40} src={src} className="h-10 rounded-md object-cover"/>{name}
              {i === 1 && <MousePointer2 size={28} className="absolute -bottom-3 right-4 fill-navy text-white drop-shadow-md"/>}
            </div>)}
        </div>
      </div>
      <RouteMap small/>
    </div>
    <div className="landing-float absolute -right-3 -bottom-4 flex items-center gap-3 rounded-xl p-5 font-bold">
      <CheckCircle2 className="text-pine"/>Đã thêm vào lịch trình
    </div>
  </div>;
}

export function Finance() {
  const kpis = [["Tổng ngân sách", budget], ["Đã chi tiêu", spent], ["Còn lại", budget - spent]] as const;
  return <div className="landing-window relative mb-7 p-7 pb-12 tabular-nums">
    <h3 className="text-xl font-extrabold">Quản lý ngân sách</h3>
    <p className="mt-1 text-ink">Đà Nẵng – Hội An</p>
    <div className="my-5 grid grid-cols-3 divide-x divide-border rounded-xl bg-canvas py-4">
      {kpis.map(([label, amount]) => <div key={label} className="px-4 text-ink">
        {label}<strong className="mt-1 block text-lg font-extrabold text-navy">{formatCurrency(amount)}</strong>
      </div>)}
    </div>
    <div className="flex items-center gap-4 font-bold text-primary">
      <div className="h-2.5 flex-1 rounded-full bg-primary-soft">
        <div className="h-full rounded-full bg-primary" style={{ width: spent / budget * 100 + "%" }}/>
      </div>
      {shareOf(spent, budget)}
    </div>
    <div className="mt-6 flex items-center justify-around gap-6">
      <div className="w-[30%] max-w-[166px]"><Ring segments={costs}/></div>
      <div className="w-[60%] space-y-3">
        {costs.map(({ label, amount, color }) => <div key={label} className="flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ background: color }}/>{label}
          <strong className="ml-auto">{formatCurrency(amount)}</strong>
          <span className="w-16 text-right text-ink">{shareOf(amount, spent)}</span>
        </div>)}
      </div>
    </div>
    <div className="landing-float absolute -right-3 -bottom-10 flex items-center gap-2 rounded-2xl px-5 py-3">
      <Avatar index={1} size={44}/><ArrowRight className="text-primary" size={18}/><Avatar index={0} size={44}/>
      <strong className="mx-1">{formatCurrency(450_000)}</strong>
      <span className="rounded-full bg-seafoam px-3 py-1 text-xs font-bold text-pine">Đã thanh toán</span>
    </div>
  </div>;
}

export function Team() {
  return <>
    <svg className="absolute inset-0 size-full text-primary/40" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 600 400">
      <path stroke="currentColor" strokeWidth="2" strokeDasharray="6 6" fill="none" d="M120 0Q-56 115 65 300T570 85Q609 19 395 21"/>
    </svg>
    <div className="absolute top-20 left-0"><Avatar index={0}/></div>
    <div className="absolute top-7 right-0"><Avatar index={1}/></div>
    <div className="absolute bottom-12 left-2"><Avatar index={3}/></div>
    <div className="landing-window relative mx-auto w-[78%] p-6">
      <h3 className="text-xl font-extrabold">Thành viên chuyến đi</h3>
      <div className="mt-5 mb-3 flex gap-2">
        <span className="flex flex-1 items-center gap-2 rounded-lg border border-border px-3 text-ink"><Mail size={16}/>Nhập địa chỉ email</span>
        <span className="rounded-lg bg-primary px-4 py-3 font-bold text-white">Gửi lời mời</span>
      </div>
      <div className="divide-y divide-border">
        {members.map(([name, id, role], index) => <div key={id} className="flex items-center gap-2 py-2.5 font-semibold">
          <Avatar index={index} size={46}/>{name}
          <span className={"ml-auto rounded-full px-3 py-1.5 text-xs " + (index === 0 ? "bg-seafoam text-pine" : index === 3 ? "bg-surface-low text-ink" : "bg-primary-soft text-primary")}>{role}</span>
        </div>)}
      </div>
    </div>
    <div className="landing-float absolute right-1 -bottom-8 flex items-center gap-3 rounded-xl p-5 font-semibold">
      <CheckCircle2 className="text-pine"/>Hoàng Nam đã tham gia chuyến đi
    </div>
  </>;
}
