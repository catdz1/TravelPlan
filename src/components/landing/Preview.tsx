import { GripVertical } from "lucide-react";
import Image from "next/image";
import { formatCurrency } from "@/lib/format";
import { activities, members, spent } from "./illustration";

export function Avatar({ index, size = 36 }: { index: number; size?: number }) {
  return <Image unoptimized alt="" width={size} height={size} src={"/images/avatars/" + members[index][1] + ".jpg"}
    style={{ width: size, height: size, objectPosition: index === 1 ? "80% center" : index === 3 ? "90% center" : "center" }} className="rounded-full border-2 border-white object-cover"/>;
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
  return <div className="route-map grid place-items-center overflow-hidden rounded-xl bg-sightseeing-soft" aria-label="Lộ trình từ Mỹ Khê đến Hội An" role="img">
    <div className="relative aspect-[5/3]">
      <Image unoptimized fill src="/images/landing/map.svg" alt=""/>
      {[[55, 17], [43, 50], [30, 82]].map(([x, y], i) =>
        <span key={x} style={{ left: x + "%", top: y + "%" }}
          className={"map-marker absolute grid -translate-1/2 place-items-center rounded-full border-white bg-primary font-bold text-white shadow-md " +
            (small ? "size-5 border-2 text-xs" : "size-6 border-2 text-xs")}>{i + 1}</span>)}
    </div>
  </div>;
}

export function Preview() {
  return <figure aria-label="Minh họa lịch trình Đà Nẵng – Hội An"
    className="preview landing-window pointer-events-none relative mx-auto mt-7 w-[91%] max-w-[992px] p-4 text-left select-none sm:mt-8 lg:w-[calc(100%-160px)] lg:px-5">
    <div className="flex flex-wrap items-center gap-3 border-b border-border pb-2.5">
      <h3 className="text-[clamp(22px,1.7vw,26px)] leading-tight font-extrabold tracking-tight max-sm:w-full">Đà Nẵng – Hội An</h3>
      <span className="rounded-lg bg-seafoam px-2.5 py-1 text-xs font-bold text-pine">4 ngày 3 đêm</span>
      <div className="ml-auto flex -space-x-2.5">
        {[0, 1, 3].map(i => <Avatar key={i} index={i}/>)}
        <span className="grid size-9 place-items-center rounded-full border-2 border-white bg-primary-soft text-sm font-bold text-primary">+1</span>
      </div>
    </div>
    <div className="mt-3 grid gap-4 lg:grid-cols-[51fr_49fr] lg:gap-x-5">
      <div className="lg:border-r lg:border-border lg:pr-5">
        <div className="mb-2.5 grid grid-cols-4 gap-1 border-b border-border pb-1.5 font-semibold text-ink sm:text-[13px]">
          {[1, 2, 3, 4].map(day => <span key={day} className="grid h-7.5 place-items-center rounded-md first:bg-primary first:font-bold first:text-white">Ngày {day}</span>)}
        </div>
        <div className="grid gap-1.5">
          {activities.map(([time, name, src]) =>
            <div key={name} className="flex min-h-[52px] items-center gap-2 rounded-lg border border-border px-2 font-bold sm:gap-3 lg:px-3">
              <GripVertical className="shrink-0 text-ink/50" size={14}/>
              <span className="tabular-nums sm:text-sm">{time}</span>
              <Image unoptimized alt="" width={80} height={40} src={src} className="h-10 w-[22%] max-w-20 rounded-md object-cover"/>
              <span className="sm:text-[13px]">{name}</span>
            </div>)}
        </div>
      </div>
      <RouteMap/>
    </div>
    <div className="floating-budget landing-float flex items-center gap-3 rounded-xl p-3.5">
      <div className="w-15">
        <Ring segments={[{ amount: 50, color: "var(--color-primary)" }, { amount: 29, color: "var(--color-lagoon)" }, { amount: 21, color: "var(--color-apricot)" }]}/>
      </div>
      <div className="border-l border-border pl-3">
        <p className="mb-0.5 text-[13px] font-medium text-ink">Đã chi tiêu</p>
        <strong className="text-[19px] font-extrabold tabular-nums">{formatCurrency(spent)}</strong>
      </div>
    </div>
  </figure>;
}
