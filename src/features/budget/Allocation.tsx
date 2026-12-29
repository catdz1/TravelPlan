import { useState } from "react";
import { Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Lightbulb } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { categoryColor } from "@/lib/category-theme";
import { categoryBreakdown, totalSpent } from "@/lib/selectors";
import { formatCurrency, formatPercent } from "@/lib/format";
import type { Expense } from "@/types/travel";

export function Allocation({ expenses, percentUsed }: { expenses: Expense[]; percentUsed: number }) {
  const [details, setDetails] = useState(false);
  const slices = categoryBreakdown(expenses).map(item => ({ ...item, fill: categoryColor(item.category) }));
  const top = slices.reduce((a,b) => a.amount >= b.amount ? a : b);
  return <Card className="flex min-w-0 flex-col gap-4 p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold">Phân bổ chi phí theo danh mục</h2>
      {expenses.length > 0 && <button className="text-xs font-semibold text-primary hover:underline" onClick={() => setDetails(true)}>Xem chi tiết</button>}
    </div>
    <p className="-mt-3 text-xs text-muted">Tổng chi tiêu thực tế {formatCurrency(totalSpent(expenses))}</p>
      <div className="my-auto flex flex-col items-center gap-4 min-[1240px]:flex-row">
      {top.amount ? <div className="relative mx-auto size-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 176, height: 176 }}>
          <PieChart>
            <Pie data={slices.filter(s => s.amount)} nameKey="category" dataKey="amount" innerRadius={61} outerRadius={84}
              startAngle={90} endAngle={-270} isAnimationActive={false} strokeWidth={2} />
            <Tooltip wrapperStyle={{ zIndex: 2 }} formatter={value => formatCurrency(Number(value))} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-xs text-muted">
          Cao nhất<strong className="my-1 text-base text-text">{top.category}</strong>
          <span className="font-semibold text-primary">{formatPercent(top.percent)}</span>
        </div>
      </div> : <div className="mx-auto grid size-44 shrink-0 place-items-center rounded-full border-[20px] border-surface-low p-3 text-center text-xs text-muted">Chưa có chi phí để phân bổ.</div>}
      <div className="w-full space-y-4 text-xs">
        {slices.map(s => <div key={s.category} className="flex flex-wrap items-center gap-2 tabular-nums">
          <span className="size-3 rounded-full" style={{ backgroundColor: s.fill }} />
          <span className="mr-auto">{s.category}</span>
          <strong className="font-semibold">{formatCurrency(s.amount)}</strong>
          <span className="w-12 text-right text-muted">{formatPercent(s.percent)}</span>
        </div>)}
      </div>
    </div>
    {top.amount > 0 && <p className="mt-auto flex gap-2 rounded-xl bg-primary-soft p-3 text-xs leading-5 text-primary">
      <Lightbulb size={17} className="mt-0.5 shrink-0" />
      {top.category} chiếm tỷ trọng cao nhất ({formatPercent(top.percent)}). {percentUsed > 100
        ? "Đã vượt ngân sách " + formatPercent(percentUsed - 100)
        : "Ngân sách còn lại " + formatPercent(100 - percentUsed)}.
    </p>}
    {details && <Modal open title="Chi tiết theo hạng mục" onClose={() => setDetails(false)}>
      {slices.map(s => <section className="mb-4" key={s.category}>
        <h3 className="mb-2 flex justify-between font-semibold" style={{ color: s.fill }}>{s.category}<span>{formatCurrency(s.amount)}</span></h3>
        {expenses.filter(e => e.category === s.category).map(e => <p className="flex justify-between gap-4 py-1 text-xs" key={e.id}>
          {e.description}<span className="whitespace-nowrap">{formatCurrency(e.amount)}</span>
        </p>)}
      </section>)}
    </Modal>}
  </Card>;
}
