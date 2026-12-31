import { useWorkspace } from "@/components/layout/Workspace";
import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Info, Shuffle, Undo2, UserPlus, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { Modal } from "@/components/ui/Modal";
import { ApiError } from "@/services/api";
import { useBudgetMutations, type SettlementAction } from "@/hooks/useBudgetMutations";
import { splitCost } from "@/lib/split-cost";
import { outstandingByCreditor } from "@/lib/outstanding";
import { formatCurrency } from "@/lib/format";
import type { TravelState } from "@/types/travel";

export function Settlement({ data }: { data: TravelState }) {
  const { viewer, owner, base } = useWorkspace();
  const [open, setOpen] = useState(false);
  const { toggleSettlement } = useBudgetMutations();
  const sending = useRef(false);
  const [retry, setRetry] = useState<SettlementAction>();
  function submit(action: SettlementAction) {
    if (sending.current || viewer) return;
    sending.current = true;
    toggleSettlement.mutate(action, {
      onSettled: (_, error) => {
        sending.current = false;
        const unknown = error && (!(error instanceof ApiError) || error.status >= 500 || error.status === 408);
        setRetry(unknown && "requestId" in action ? action : undefined);
      },
    });
  }
  const { balances, transactions } = splitCost(data.members, data.expenses, data.settlements, data.trip.id);
  if (balances.length === 1) return <Card className="flex min-w-0 flex-col gap-4 p-5">
    <h2 className="text-base font-semibold">Chia tiền nhóm</h2>
    <div className="my-auto flex flex-col items-center gap-3 py-4 text-center">
      <span className="rounded-full bg-primary-soft p-3 text-primary"><Users size={20}/></span>
      <div className="max-w-sm space-y-1">
        <h3 className="font-semibold">Chuyến đi hiện có một thành viên</h3>
        <p className="text-sm leading-6 text-muted">Khi có thêm người tham gia, bạn có thể xem phần chi phí của từng người tại đây.</p>
      </div>
      {owner && <Link className="primary-link h-10" href={base + "/share"}><UserPlus size={17}/>Mời bạn đồng hành</Link>}
    </div>
  </Card>;
  const members = new Map(data.members.map(m => [m.id, m]));
  const creditors = outstandingByCreditor({ balances, transactions });
  const pending = transactions.filter(t => !t.is_settled);
  const paid = transactions.filter(t => t.is_settled);
  return <Card className="flex min-w-0 flex-col gap-4 p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-base font-semibold">Chia tiền nhóm</h2>
      <button className="flex items-center gap-2 rounded-lg bg-blue-soft px-3 py-2 text-xs font-semibold text-primary hover:brightness-95"
        onClick={() => setOpen(true)}><Shuffle size={16} />Tối ưu giao dịch</button>
    </div>
    <div className="space-y-3">
      {!viewer && toggleSettlement.isError && <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
        {toggleSettlement.error.message}
        {retry && <><button className="font-semibold underline" onClick={() => submit(retry)}>Thử lại thanh toán</button>
          <button className="underline" onClick={() => {
            if (window.confirm("Thanh toán có thể đã được ghi. Dừng thử lại và kiểm tra lịch sử trước khi tạo giao dịch mới?")) setRetry(undefined);
          }}>Dừng thử lại</button></>}
      </div>}
      {!pending.length && <p className="py-4 text-center text-muted">Không có khoản nào cần chuyển.</p>}
      {[...pending, ...paid].map(t => {
        const from = members.get(t.from_member_id)!;
        const to = members.get(t.to_member_id)!;
        const payer = balances.find(b => b.memberId === from.id)!;
        return <div key={t.is_settled ? t.settlement_id : from.id + ":" + to.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-canvas p-3">
          <div className={`flex w-full min-w-0 items-center gap-2 sm:w-auto sm:flex-1 ${t.is_settled ? "opacity-50" : ""}`}>
            <UserAvatar src={from.avatar_url} name={from.name} className="size-10" />
            <div className="mr-auto min-w-0 wrap-anywhere">
              <div className="flex flex-wrap items-center gap-1 font-semibold">{from.name}<ArrowRight size={16} className="text-muted" /><span className="text-primary">{to.name}</span></div>
              <p className="mt-1 text-xs text-muted">{t.is_settled ? "Lịch sử thanh toán" :
                <>Đã ứng {formatCurrency(payer.paid)} · Còn thiếu {formatCurrency(-payer.balance)}</>}</p>
            </div>
            <strong className="whitespace-nowrap text-debt tabular-nums">{formatCurrency(t.amount)}</strong>
          </div>
          <div className="ml-auto flex items-center justify-end gap-2 text-xs sm:w-36">
            {t.is_settled && <Badge tone="success">Đã trả</Badge>}
            {!viewer && <button disabled={toggleSettlement.isPending || !!retry}
              onClick={() => submit(t.is_settled ? { settlementId: t.settlement_id } : { ...t, requestId: crypto.randomUUID() })}
              className="flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-2 font-semibold whitespace-nowrap text-primary hover:bg-primary-soft">
              {t.is_settled ? <><Undo2 size={16} />Hoàn tác</> : <><Check size={16} />Đánh dấu đã trả</>}
            </button>}
          </div>
        </div>;
      })}
    </div>
    <p className="flex gap-2 text-xs leading-5 text-muted">
      <Info size={16} className="mt-0.5 shrink-0" />
      Chỉ khoản đã thanh toán mới được chia tiền. Các lần chuyển tiền đã ghi nhận vẫn được giữ khi đổi trạng thái khoản chi.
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
      <p className="mb-5 leading-6 text-muted">Ghép người còn thiếu nhiều nhất với người cần nhận nhiều nhất, rồi lặp lại đến khi cân bằng. Nhóm có {balances.length} thành viên cần {pending.length} giao dịch, tối đa {Math.max(0, balances.length - 1)} giao dịch.</p>
      <p className="mb-2 font-semibold">Số dư sau các lần thanh toán</p>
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
