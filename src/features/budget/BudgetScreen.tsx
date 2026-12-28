"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Download } from "lucide-react";
import { Loading } from "@/components/layout/Screen";
import { TripDialog } from "@/features/overview/TripDialogs";
import { Summary } from "@/features/budget/Summary";
import { Allocation } from "@/features/budget/Allocation";
import { Settlement } from "@/features/budget/Settlement";
import { Journal, AddExpense } from "@/features/budget/Journal";
import { ExpenseDialog } from "@/features/budget/ExpenseDialog";
import { useTripState } from "@/hooks/useTripState";
import { acceptedMembers, budgetKpi } from "@/lib/selectors";
import { formatDate } from "@/lib/format";
import { downloadExpenses } from "@/lib/export-csv";
import type { Expense } from "@/types/travel";

export default function Page() {
  const { data, demo, base, viewer, owner } = useTripState();
  const [editTrip, setEditTrip] = useState(false);
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  if (!data) return <Loading />;
  const { trip, expenses } = data;
  const kpi = budgetKpi(data);
  const members = acceptedMembers(data.members);
  return <div className="mx-auto max-w-[1440px] space-y-6 p-6">
    <div className="flex items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Link href={base + "/overview"} className="hover:underline">{trip.title}</Link>
          <ChevronRight size={16} /><span className="text-primary">Quản lý Ngân sách</span>
        </div>
        <h1 className="text-[26px] font-bold">Quản lý Ngân sách Chi tiết</h1>
        {!demo && <p className="text-xs font-semibold text-mint">Đã lưu trên máy chủ</p>}
        <p className="text-muted">Theo dõi chi tiêu và chia tiền cho {members.length} thành viên đã tham gia · {formatDate(trip.start_date)} – {formatDate(trip.end_date)}</p>
      </div>
      <div className="flex shrink-0 gap-3">
        <button onClick={() => downloadExpenses(data)} className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 font-semibold hover:bg-surface-low">
          <Download size={17} />Xuất báo cáo
        </button>
        {!viewer && <AddExpense onClick={() => setEditing("new")} />}
      </div>
    </div>
    <Summary budget={trip.total_budget} kpi={kpi} count={members.length} edit={owner ? () => setEditTrip(true) : undefined} />
    <div className="grid gap-5 lg:grid-cols-[5fr_7fr]">
      <Allocation expenses={expenses} percentUsed={kpi.percentUsed} />
      <Settlement data={data} />
    </div>
    <Journal data={data} edit={item => setEditing(item ?? "new")} />
    {!viewer && editing && <ExpenseDialog expense={editing === "new" ? undefined : editing} members={members}
      date={trip.start_date} onClose={() => setEditing(null)} />}
    {owner && editTrip && <TripDialog trip={trip} onClose={() => setEditTrip(false)} />}
  </div>;
}
