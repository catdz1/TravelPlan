"use client";

import { useOffline } from "@/hooks/useOffline";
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
import { useBudgetStatus, useSyncPause } from "@/components/layout/Workspace";
import { usePendingExpense } from "@/hooks/usePendingExpense";
import { useTripState } from "@/hooks/useTripState";
import { acceptedMembers, budgetKpi, isPaid } from "@/lib/selectors";
import { formatDate } from "@/lib/format";
import { downloadExpenses } from "@/lib/export-csv";
import type { PendingExpense } from "@/lib/pending-expense-store";
import type { Expense } from "@/types/travel";

export default function Page() {
  const { data, base, viewer, owner } = useTripState();
  const offline = useOffline();
  const status = useBudgetStatus();
  const [editTrip, setEditTrip] = useState(false);
  const { draft, checking, storageKey } = usePendingExpense();
  const [editing, setEditing] = useState<Expense | { draft?: PendingExpense } | null>(null);
  useSyncPause(draft?.phase === "patch");
  if (!data) return <Loading />;
  const { trip, expenses } = data;
  const kpi = budgetKpi(data);
  const members = acceptedMembers(data.members);
  return <div className="workspace-shell space-y-4 py-5 lg:max-h-[calc(100dvh-4rem)] lg:overflow-y-auto print:max-h-none print:overflow-visible">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <Link href={base + "/overview"} className="flex items-center gap-1.5 text-xs font-semibold wrap-anywhere text-primary hover:underline">
          <MapPin size={16} className="shrink-0"/>{trip.title}
        </Link>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-2xl font-bold sm:text-[26px]">Ngân sách chuyến đi</h1>
          <span role="status">
            <Badge tone={status === "failed" ? "error" : status === "saving" || offline || editing || checking ? "info" : draft ? "warning" : "success"}>
              {status === "saving" ? "Đang lưu..." : status === "failed" ? "Lưu thất bại" : checking ? "Đang đối chiếu…" : draft ? "Có bản nháp chưa lưu" : offline ? "Ngoại tuyến" : editing ? "Đang soạn" : "Đã lưu trên máy chủ"}
            </Badge>
          </span>
        </div>
        <p className="text-[13px] text-muted">{members.length} thành viên đã tham gia · {formatDate(trip.start_date)} – {formatDate(trip.end_date)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {draft && !checking && !editing && <button type="button" className="secondary-link h-10" onClick={() => setEditing({ draft })}>
          Mở lại bản nháp
        </button>}
        <button onClick={() => downloadExpenses(data)} className="secondary-link h-10">
          <Download size={17} />Xuất báo cáo
        </button>
        {!viewer && <Button className="h-10" disabled={checking} onClick={() => setEditing({})}><Plus size={17}/>Thêm khoản chi</Button>}
      </div>
    </div>
    <Summary budget={trip.total_budget} kpi={kpi} count={members.length} edit={owner ? () => setEditTrip(true) : undefined} />
    <div className="grid gap-4 lg:grid-cols-[5fr_7fr]">
      <Allocation expenses={expenses.filter(isPaid)} percentUsed={kpi.percentUsed} />
      <Settlement data={data} />
    </div>
    <Journal data={data} edit={viewer ? undefined : setEditing} />
    {!viewer && editing && <ExpenseDialog key={storageKey} storageKey={storageKey}
      draft={"draft" in editing ? editing.draft : undefined} expenses={expenses} expense={"id" in editing ? editing : undefined} members={members}
      date={trip.start_date} onClose={() => setEditing(null)} />}
    {owner && editTrip && <TripDialog trip={trip} onClose={() => setEditTrip(false)} />}
  </div>;
}
