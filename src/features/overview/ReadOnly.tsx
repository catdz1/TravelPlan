"use client";

import { Screen } from "@/components/layout/Screen";
import { useWorkspace } from "@/components/layout/Workspace";
import { formatCurrency, formatDate } from "@/lib/format";
import { budgetKpi } from "@/lib/selectors";
import { roles } from "@/services/api";

export function ReadOnly({ budget = false }: { budget?: boolean }) {
  const { data } = useWorkspace();
  if (!data) return null;
  const { trip, members, expenses } = data;
  const { totalSpent, remaining } = budgetKpi(data);
  return <Screen title={budget ? "Ngân sách" : "Chia sẻ & Cộng tác"} section={trip.title}
    description="Thêm chi tiêu, chia tiền nhóm, mời thành viên và tạo liên kết công khai sẽ mở ở bản cập nhật PR 4"
    stats={budget ? [["Ngân sách", formatCurrency(trip.total_budget)], ["Đã chi", formatCurrency(totalSpent)], ["Còn lại", formatCurrency(remaining)]] :
      [["Thành viên", members.length], ["Quyền truy cập", trip.share_access === "private" ? "Riêng tư" : "Công khai"]]}>
    <h2 className="mb-3 font-semibold text-text">Thành viên ({members.length})</h2>
    {members.map(m => <p key={m.id} className="mb-2">{m.name} · {roles[m.role.toUpperCase() as keyof typeof roles]} {m.email}</p>)}
    {budget && <><h2 className="my-3 font-semibold text-text">Khoản chi ({expenses.length})</h2>
      {!expenses.length && <p>Chưa có khoản chi nào.</p>}
      {expenses.map(e => <p key={e.id}>{formatDate(e.date)} · {e.description} · {formatCurrency(e.amount)}</p>)}</>}
  </Screen>;
}
