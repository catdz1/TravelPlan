import { GripVertical } from "lucide-react";
import Image from "next/image";
import { formatCurrency } from "@/lib/format";
import { activities, members, spent } from "./illustration";

export function Avatar({ index, size = 56 }: { index: number; size?: number }) {
  return <Image unoptimized alt="" width={size} height={size} src={"/images/avatars/" + members[index][1] + ".jpg"}
    style={{ width: size, height: size, objectPosition: index === 1 ? "80% center" : index === 3 ? "90% center" : "center" }} className="rounded-full border-[3px] border-white object-cover"/>;
}

export function Ring({ segments }: { segments: { color: string; amount: number }[] }) {
  const total = segments.reduce((s, item) => s + item.amount, 0);
  return <svg aria-hidden="true" viewBox="0 0 100 100" className="aspect-square w-full -rotate-90 fill-none">
    {segments.map(({ color, amount }, i) => {
      const start = segments.slice(0, i).reduce((s, item) => s + item.amount, 0);
      return <circle key={color} cx="50" cy="50" r="41" stroke={color} strokeWidth="18" pathLength="100"
        strokeDasharray={(100 * amount / total - 0.8) + " 100"} strokeDashoffset={-100 * start / total}/>;
    })}
  </svg>;
}

export function RouteMap({ small = false }: { small?: boolean }) {
  return <div className="relative min-h-60 overflow-hidden rounded-[14px] bg-sightseeing-soft" aria-label="Lộ trình từ Mỹ Khê đến Hội An" role="img">
    <Image unoptimized fill src="/images/landing/map.svg" alt=""/>
    {[[55, 17], [43, 50], [30, 82]].map(([x, y], i) =>
      <span key={x} style={{ left: x + "%", top: y + "%" }}
        className={"map-marker absolute grid -translate-1/2 place-items-center rounded-full border-white bg-primary font-bold text-white shadow-md " +
          (small ? "size-6 border-2 text-xs" : "size-[34px] border-[3px] text-lg")}>{i + 1}</span>)}
  </div>;
}

export function Preview() {
  return <figure aria-label="Minh họa lịch trình Đà Nẵng – Hội An"
    className="preview landing-window pointer-events-none relative mx-auto mt-[50px] min-h-[480px] w-[79%] max-w-[1180px] p-7 text-left select-none">
    <div className="flex flex-wrap items-center gap-5 border-b border-border pb-4">
      <h3 className="text-[clamp(34px,2.5vw,38px)] font-extrabold tracking-tight">Đà Nẵng – Hội An</h3>
      <span className="rounded-xl bg-seafoam px-4 py-2 font-bold text-pine">4 ngày 3 đêm</span>
      <div className="ml-auto flex -space-x-3.5">
        {[0, 1, 3].map(i => <Avatar key={i} index={i}/>)}
        <span className="grid size-14 place-items-center rounded-full border-[3px] border-white bg-primary-soft text-xl font-bold text-primary">+1</span>
      </div>
    </div>
    <div className="mt-5 grid gap-6 lg:grid-cols-[46fr_54fr]">
      <div className="lg:border-r lg:border-border lg:pr-6">
        <div className="mb-4 grid grid-cols-4 gap-1 border-b border-border pb-3 text-lg font-semibold text-ink">
          {[1, 2, 3, 4].map(day => <span key={day} className="grid h-[42px] place-items-center rounded-lg first:bg-primary first:font-bold first:text-white">Ngày {day}</span>)}
        </div>
        <div className="grid gap-3">
          {activities.map(([time, name, src]) =>
            <div key={name} className="flex min-h-20 items-center gap-[clamp(8px,1vw,16px)] rounded-xl border border-border px-3 font-bold">
              <GripVertical className="shrink-0 text-ink/50" size={20}/>
              <span className="text-[clamp(18px,1.3vw,20px)] tabular-nums">{time}</span>
              <Image unoptimized alt="" width={116} height={60} src={src} className="h-[60px] w-[clamp(80px,7.6vw,116px)] rounded-[10px] object-cover"/>
              <span className="text-[clamp(16px,1.2vw,18px)]">{name}</span>
            </div>)}
        </div>
      </div>
      <RouteMap/>
    </div>
    <div className="floating-budget landing-float flex items-center gap-5 rounded-[18px] p-5">
      <div className="w-[90px]">
        <Ring segments={[{ amount: 50, color: "var(--color-primary)" }, { amount: 29, color: "var(--color-lagoon)" }, { amount: 21, color: "var(--color-apricot)" }]}/>
      </div>
      <div className="border-l border-border pl-5">
        <p className="mb-1 text-lg font-medium text-ink">Đã chi tiêu</p>
        <strong className="text-[28px] font-extrabold tabular-nums">{formatCurrency(spent)}</strong>
      </div>
    </div>
  </figure>;
}
