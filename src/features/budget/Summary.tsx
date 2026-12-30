import { Banknote, Pencil, PiggyBank, Users, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { formatCurrency, formatPercent } from "@/lib/format";
import type { BudgetKpi } from "@/types/travel";

const levels = {
  safe: { label: "Hợp lý", tone: "success", text: "text-mint", bar: "bg-primary" },
  warning: { label: "Cảnh báo", tone: "warning", text: "text-amber", bar: "bg-amber" },
  danger: { label: "Vượt ngân sách", tone: "error", text: "text-danger", bar: "bg-danger" },
} as const;

export function Summary({ kpi, budget, count, edit }: { kpi: BudgetKpi; budget: number; count: number; edit?: () => void }) {
  const { remaining, totalSpent, percentUsed, averagePerPerson } = kpi;
  const level = levels[kpi.level];
  const cards = [
    { label: "Tổng ngân sách dự kiến", value: budget, icon: Wallet, color: "bg-blue-soft text-primary",
      detail: edit && <button onClick={edit} className="flex items-center gap-2 text-primary hover:underline"><Pencil size={16} />Sửa ngân sách</button> },
    { label: "Đã chi tiêu", value: totalSpent, icon: Banknote, color: "bg-amber-soft text-amber",
      detail: <><Badge tone="warning">{formatPercent(percentUsed)}</Badge> ngân sách đã dùng</> },
    { label: "Còn lại", value: remaining, icon: PiggyBank, color: "bg-mint-soft text-mint",
      text: level.text, detail: !budget && !totalSpent ? "Chưa đặt ngân sách" : remaining < 0 ? "Đã vượt hạn mức" : formatPercent(100 - percentUsed) + " ngân sách" },
    { label: "Chi phí trung bình/người", value: averagePerPerson, icon: Users, color: "bg-primary-soft text-primary",
      detail: count + " thành viên đã tham gia" },
  ];
  return <section className="space-y-4">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {cards.map(({ label, value, icon: Icon, color, detail, text }) => <Card key={label} className="min-w-0 space-y-1.5 p-3 wrap-anywhere sm:p-4">
        <div className="flex items-center justify-between gap-1 text-xs font-medium sm:text-sm text-muted">
          {label}<span className={`rounded-lg p-1.5 sm:p-2 ${color}`}><Icon size={19} /></span>
        </div>
        <p className={`text-base font-bold sm:text-xl xl:text-2xl tabular-nums ${text ?? ""}`}>{formatCurrency(value)}</p>
        <div className="flex min-h-6 flex-wrap items-center gap-1 text-xs text-muted">{detail}</div>
      </Card>)}
    </div>
    <Card className="p-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">Tiến trình sử dụng ngân sách</h2>
        {(budget > 0 || totalSpent > 0) && <Badge tone={level.tone}>{level.label}</Badge>}
        <div className="text-xs tabular-nums sm:ml-auto sm:text-sm"><strong>{formatCurrency(totalSpent)}</strong> / {formatCurrency(budget)}
          <span className={level.text}> ({remaining >= 0 ? "Còn" : "Vượt"} {formatCurrency(Math.abs(remaining))})</span>
        </div>
      </div>
      <div className="relative mt-4 mb-7 h-3 rounded-full bg-surface-low text-xs text-muted">
        <div className={`h-full rounded-full transition-all ${level.bar}`} style={{ width: Math.min(percentUsed, 100) + "%" }} />
        <span className="absolute top-5 left-0">0%</span>
        {[50, 80].map(mark => <div key={mark} className="absolute top-0 h-full w-px bg-text/50" style={{ left: mark + "%" }}>
          <span className="absolute top-5 -translate-x-1/2 whitespace-nowrap">{mark}%{mark === 80 && <span className="max-sm:sr-only"> (Cảnh báo)</span>}</span>
        </div>)}
        <span className="absolute top-5 right-0">100%</span>
      </div>
    </Card>
  </section>;
}
