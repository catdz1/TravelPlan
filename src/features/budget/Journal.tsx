import { useWorkspace } from "@/components/layout/Workspace";
import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { useBudgetMutations } from "@/hooks/useBudgetMutations";
import { useUiStore } from "@/store/useUiStore";
import { categoryTheme, activityCategories, toActivityCategory } from "@/lib/category-theme";
import { formatDate, formatCurrency } from "@/lib/format";
import type { Expense, TravelState } from "@/types/travel";

export function AddExpense({ onClick }: { onClick: () => void }) {
  return <Button onClick={onClick}><Plus size={17} />Thêm khoản chi</Button>;
}

export function Journal({ data, edit }: { data: Pick<TravelState, "days" | "expenses" | "members">; edit?: (item?: Expense) => void }) {
  const viewer = useWorkspace().viewer || !edit;
  const [date, setDate] = useState("");
  const [category, setCategory] = useState("");
  const [deleting, setDeleting] = useState<Expense>();
  const { removeExpense, updateExpense } = useBudgetMutations();
  const toast = useUiStore(s => s.toast);
  const [keyword, setKeyword] = useState("");
  const query = keyword.trim().toLowerCase();
  const names = new Map(data.members.map(m => [m.id, m.name]));
  const dates = [...new Set([...data.days, ...data.expenses].map(d => d.date))].sort();
  const rows = data.expenses.filter(e => (!date || e.date === date) && (!category || e.category === category) &&
    [e.description, e.category, names.get(e.payer_id), formatDate(e.date), formatCurrency(e.amount)].join(" ").toLowerCase().includes(query)
  ).sort((a,b) => b.date.localeCompare(a.date));

  return <Card className="overflow-hidden">
    <div className="flex flex-wrap items-center gap-3 p-5">
      <h2 className="mr-auto text-lg font-semibold">Nhật ký chi tiêu chi tiết</h2>
      <input type="search" aria-label="Tìm khoản chi" placeholder="Tìm khoản chi" value={keyword} onChange={e => setKeyword(e.target.value)} className="w-40 rounded-lg border border-border px-3 py-2"/>
      <Select aria-label="Lọc ngày" value={date} onChange={e => setDate(e.target.value)}>
        <option value="">Tất cả các ngày</option>
        {dates.map(d => <option key={d} value={d}>{formatDate(d)}</option>)}
      </Select>
      <Select aria-label="Lọc hạng mục" value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">Tất cả hạng mục</option>
        {activityCategories.map(c => <option key={c}>{categoryTheme[c].label}</option>)}
      </Select>
      {!viewer && <AddExpense onClick={() => edit?.()} />}
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left [&_td]:px-4 [&_td]:py-4 [&_th]:px-4 [&_th]:py-3">
        <thead className="bg-surface-low text-xs whitespace-nowrap text-muted">
          <tr><th>Ngày</th><th>Hạng mục</th><th>Mô tả</th><th>Người thanh toán</th><th className="text-right">Số tiền</th><th>Trạng thái</th>{!viewer && <th>Thao tác</th>}</tr>
        </thead>
        <tbody>
          {rows.map(e => <tr key={e.id} className="border-t border-border whitespace-nowrap hover:bg-canvas">
            <td>{formatDate(e.date)}</td>
            <td><Badge className={categoryTheme[toActivityCategory(e.category)].badge}>{e.category}</Badge></td>
            <td className="min-w-48 wrap-anywhere whitespace-normal">{e.description}</td>
            <td>{names.get(e.payer_id)}</td>
            <td className="text-right font-semibold tabular-nums">{formatCurrency(e.amount)}</td>
            <td>{viewer ? (e.status === "paid" ? <Badge tone="success">Đã thanh toán</Badge> : <Badge tone="warning">Chờ xác nhận</Badge>) : <button title="Đổi trạng thái xác minh" onClick={() => updateExpense.mutate({
              id: e.id, patch: { status: e.status === "paid" ? "pending" : "paid" },
            })}>
              {e.status === "paid" ? <Badge tone="success">Đã thanh toán</Badge> : <Badge tone="warning">Chờ xác nhận</Badge>}
            </button>}</td>
            {!viewer && <td><div className="flex gap-4 text-muted">
              <button className="hover:text-primary" aria-label={"Sửa " + e.description} onClick={() => edit?.(e)}><Pencil size={16} /></button>
              <button className="hover:text-danger" aria-label={"Xóa " + e.description} onClick={() => setDeleting(e)}><Trash2 size={16} /></button>
            </div></td>}
          </tr>)}
        </tbody>
      </table>
      {!rows.length && <p className="p-8 text-center text-muted">{data.expenses.length ? "Không tìm thấy khoản chi phù hợp với bộ lọc." : "Chưa có khoản chi nào."}</p>}
    </div>
    {!viewer && deleting && <Modal open title="Xóa khoản chi" onClose={() => setDeleting(undefined)}>
      <p>Bạn có muốn xóa “{deleting.description}” trị giá {formatCurrency(deleting.amount)}?</p>
      <div className="mt-6 flex justify-end gap-4">
        <button onClick={() => setDeleting(undefined)}>Hủy</button>
        <Button className="bg-danger! hover:opacity-90" disabled={removeExpense.isPending} onClick={() =>
          removeExpense.mutate(deleting.id, { onSuccess: () => {
            setDeleting(undefined);
            toast("Đã xóa khoản chi.");
          } })}>Xác nhận xóa</Button>
      </div>
    </Modal>}
  </Card>;
}
