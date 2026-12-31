"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, MapPin, Plus } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Loading } from "@/components/layout/Screen";
import { TripDialog } from "@/features/overview/TripDialogs";
import { Summary } from "@/features/budget/Summary";
import { Allocation } from "@/features/budget/Allocation";
import { Settlement } from "@/features/budget/Settlement";
import { Journal } from "@/features/budget/Journal";
import { ExpenseDialog } from "@/features/budget/ExpenseDialog";
import { useBudgetStatus } from "@/components/layout/Workspace";
import type { ExpenseDraft } from "@/hooks/useBudgetMutations";
import { useTripState } from "@/hooks/useTripState";
import { acceptedMembers, budgetKpi, isPaid } from "@/lib/selectors";
import { formatDate } from "@/lib/format";
import { downloadExpenses } from "@/lib/export-csv";
import type { Expense } from "@/types/travel";

export default function Page() {
  const { data, base, viewer, owner } = useTripState();
  const status = useBudgetStatus();
  const [editTrip, setEditTrip] = useState(false);
  const [draft, setDraft] = useState<ExpenseDraft>();
  const [editing, setEditing] = useState<Expense | "new" | null>(null);
  if (!data) return <Loading />;
  const { trip, expenses } = data;
  const kpi = budgetKpi(data);
  const members = acceptedMembers(data.members);
  return <div className="workspace-shell space-y-4 py-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <Link href={base + "/overview"} className="flex items-center gap-1.5 text-xs font-semibold wrap-anywhere text-primary hover:underline">
          <MapPin size={16} className="shrink-0"/>{trip.title}
        </Link>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-2xl font-bold sm:text-[26px]">Ngân sách chuyến đi</h1>
          <span role="status">
            <Badge tone={status === "failed" ? "error" : status === "saving" ? "info" : "success"}>
              {status === "saving" ? "Đang lưu..." : status === "failed" ? "Lưu thất bại" : "Đã lưu trên máy chủ"}
            </Badge>
          </span>
        </div>
        <p className="text-[13px] text-muted">{members.length} thành viên đã tham gia · {formatDate(trip.start_date)} – {formatDate(trip.end_date)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => downloadExpenses(data)} className="secondary-link h-10">
          <Download size={17} />Xuất báo cáo
        </button>
        {!viewer && <Button onClick={() => setEditing("new")}><Plus size={17}/>Thêm khoản chi</Button>}
      </div>
    </div>
    <Summary budget={trip.total_budget} kpi={kpi} count={members.length} edit={owner ? () => setEditTrip(true) : undefined} />
    <div className="grid gap-4 lg:grid-cols-[5fr_7fr]">
      <Allocation expenses={expenses.filter(isPaid)} percentUsed={kpi.percentUsed} />
      <Settlement data={data} />
    </div>
    <Journal data={data} edit={viewer ? undefined : setEditing} />
    {!viewer && editing && <ExpenseDialog draft={editing === "new" ? draft : undefined} remember={setDraft} expenses={expenses} expense={editing === "new" ? undefined : editing} members={members}
      date={trip.start_date} onClose={() => setEditing(null)} />}
    {owner && editTrip && <TripDialog trip={trip} onClose={() => setEditTrip(false)} />}
  </div>;
}
