import { useWorkspace } from "@/components/layout/Workspace";
import Link from "next/link";
import { ArrowRight, BedDouble, Car, Landmark, ShoppingBag, Utensils } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { categoryTheme } from "@/lib/category-theme";
import { formatCurrency, formatDate, formatTime } from "@/lib/format";
import type { sharePreview } from "@/lib/selectors";

const icons = { accommodation: BedDouble, transport: Car, food: Utensils, sightseeing: Landmark, shopping: ShoppingBag };

export function Timeline({ days }: Pick<ReturnType<typeof sharePreview>, "days">) {
  const { base, placeUrl } = useWorkspace();
  return <Card className="min-w-0 p-4 sm:p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-base font-semibold">Dòng thời gian tóm tắt</h2>
      <Link href={base + "/itinerary"} className="flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline">
        Xem chi tiết lịch trình <ArrowRight size={16} />
      </Link>
    </div>
    <ol>
      {days.map(day => <li key={day.id} className="relative ml-4 border-l border-border pb-5 pl-6 last:border-transparent last:pb-0">
        <span className="absolute top-0 -left-4 grid size-8 place-items-center rounded-full bg-primary font-bold text-card">{day.day_number}</span>
        <div className="mb-2 flex min-h-8 flex-wrap items-center wrap-anywhere gap-2">
          <h3 className="font-bold">{day.title.trim() || "Ngày " + day.day_number}</h3>
          <span className="rounded-full bg-surface-low px-2 py-1 text-xs text-muted">{formatDate(day.date, true)}</span>
          <strong className="ml-auto whitespace-nowrap text-primary">{formatCurrency(day.cost)}</strong>
        </div>
        {day.items.map(a => {
          const Icon = icons[a.category];
          const theme = categoryTheme[a.category];
          return <div key={a.id} className="flex items-center gap-2 py-1.5 text-[13px] wrap-anywhere tabular-nums sm:gap-3 sm:text-sm">
            <time className="shrink-0 text-xs font-semibold text-muted">{formatTime(a.start_time)}</time>
            <span title={theme.label} className={`rounded-lg p-1.5 ${theme.badge}`}><Icon size={16} /></span>
            <span>{a.place_id ? <Link className="hover:text-primary hover:underline" href={placeUrl(a.place_id)}>{a.title}</Link> : a.title}</span>
            {a.cost > 0 && <span className="ml-auto text-xs whitespace-nowrap text-muted">{formatCurrency(a.cost)}</span>}
          </div>;
        })}
      </li>)}
    </ol>
  </Card>;
}
