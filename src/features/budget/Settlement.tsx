import { useWorkspace } from "@/components/layout/Workspace";
import { useState } from "react";
import { ArrowRight, Check, Info, Shuffle, Undo2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SafeImage } from "@/components/ui/SafeImage";
import { Modal } from "@/components/ui/Modal";
import { useBudgetMutations } from "@/hooks/useBudgetMutations";
import { splitCost } from "@/lib/split-cost";
import { outstandingByCreditor } from "@/lib/outstanding";
import { formatCurrency } from "@/lib/format";
import type { TravelState } from "@/types/travel";

export function Settlement({ data }: { data: TravelState }) {
  const { viewer } = useWorkspace();
  const [open, setOpen] = useState(false);
  const { toggleSettlement } = useBudgetMutations();
  const { balances, transactions } = splitCost(data.members, data.expenses, data.settlements, data.trip.id);
  const members = new Map(data.members.map(m => [m.id, m]));
  const creditors = outstandingByCreditor({ balances, transactions });
  return <Card className="flex min-w-0 flex-col gap-4 p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold">Chia tiền nhóm</h2>
      <button className="flex items-center gap-2 rounded-lg bg-blue-soft px-3 py-2 text-xs font-semibold text-primary hover:brightness-95"
        onClick={() => setOpen(true)}><Shuffle size={16} />Tối ưu giao dịch</button>
    </div>
    <div className="space-y-3">
      {transactions.map(t => {
        const from = members.get(t.from_member_id)!;
        const to = members.get(t.to_member_id)!;
        const payer = balances.find(b => b.memberId === from.id)!;
        return <div key={from.id + ":" + to.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-low p-4">
          <div className={`flex flex-1 items-center gap-3 ${t.is_settled ? "opacity-50" : ""}`}>
            <SafeImage src={from.avatar_url} alt={from.name} className="size-10 shrink-0 rounded-full" />
            <div className="mr-auto">
              <div className="flex flex-wrap items-center gap-1 font-semibold">{from.name}<ArrowRight size={16} className="text-muted" /><span className="text-primary">{to.name}</span></div>
              <p className="mt-1 text-xs text-muted">Đã ứng {formatCurrency(payer.paid)} · Thiếu {formatCurrency(-payer.balance)}</p>
            </div>
            <strong className="whitespace-nowrap text-debt tabular-nums">{formatCurrency(t.amount)}</strong>
          </div>
          <div className="flex w-36 items-center justify-end gap-2 text-xs">
            {t.is_settled && <Badge tone="success">Đã trả</Badge>}
            {!viewer && <button disabled={toggleSettlement.isPending} onClick={() => toggleSettlement.mutate(t)}
              className="flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-2 font-semibold whitespace-nowrap text-primary hover:bg-primary-soft">
              {t.is_settled ? <><Undo2 size={16} />Hoàn tác</> : <><Check size={16} />Đánh dấu đã trả</>}
            </button>}
          </div>
        </div>;
      })}
      {!transactions.length && <p className="py-10 text-center text-muted">Không có khoản nào cần chuyển.</p>}
    </div>
    <p className="flex gap-2 text-xs leading-5 text-muted">
      <Info size={16} className="mt-0.5 shrink-0" />
      Khoản chờ xác nhận vẫn được tính vào tổng chi &amp; chia tiền; trạng thái chỉ dùng để xác minh chứng từ.
    </p>
    <div className="mt-auto space-y-2">
      {creditors.map(b => {
        return <div key={b.memberId} className="flex flex-wrap justify-between gap-3 border-t border-border pt-4 text-xs">
          <span><strong>{members.get(b.memberId)?.name}</strong> đã ứng trước tổng cộng <strong>{formatCurrency(b.paid)}</strong></span>
          <strong className="text-mint">Cần nhận lại: {formatCurrency(b.remaining)}</strong>
        </div>;
      })}
    </div>
    {open && <Modal open title="Tối ưu giao dịch" onClose={() => setOpen(false)}>
      <p className="mb-5 leading-6 text-muted">Ghép người còn thiếu nhiều nhất với người cần nhận nhiều nhất, rồi lặp lại đến khi cân bằng. Nhóm có {balances.length} thành viên cần {transactions.length} giao dịch, tối đa {Math.max(0, balances.length - 1)} giao dịch.</p>
      <p className="mb-2 font-semibold">Số dư trước khi chuyển tiền</p>
      <table className="w-full text-right text-xs tabular-nums [&_td]:py-3">
        <thead><tr><th className="text-left">Thành viên</th><th>Đã ứng</th><th>Phần chịu</th><th>Chênh lệch</th></tr></thead>
        <tbody>{balances.map(b => <tr key={b.memberId} className="border-b border-border">
          <td className="text-left">{members.get(b.memberId)?.name}</td>
          <td>{formatCurrency(b.paid)}</td><td>{formatCurrency(b.owed)}</td>
          <td className={b.balance < 0 ? "text-debt" : "text-mint"}>{formatCurrency(b.balance)}</td>
        </tr>)}</tbody>
      </table>
    </Modal>}
  </Card>;
}
