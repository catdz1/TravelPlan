import { ExpenseError } from "./ExpenseError";
import { useWorkspace } from "@/components/layout/Workspace";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card } from "@/components/ui/Card";
import { Modal, ModalCancel, useModalSubmission } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { useBudgetMutations } from "@/hooks/useBudgetMutations";
import { useUiStore } from "@/store/useUiStore";
import { categoryTheme, activityCategories, toActivityCategory } from "@/lib/category-theme";
import { formatDate, formatCurrency } from "@/lib/format";
import type { Expense, TravelState } from "@/types/travel";

export function Journal({ data, edit }: { data: Pick<TravelState, "days" | "expenses" | "members">; edit?: (item: Expense) => void }) {
  const viewer = useWorkspace().viewer || !edit;
  const [date, setDate] = useState("");
  const [category, setCategory] = useState("");
  const removal = useModalSubmission();
  const [deleting, setDeleting] = useState<Expense>();
  const { removeExpense, updateExpense } = useBudgetMutations();
  const toast = useUiStore(s => s.toast);
  const [keyword, setKeyword] = useState("");
  const query = keyword.trim().toLowerCase();
  const names = new Map(data.members.map(m => [m.id, m.name]));
  const waiting = data.expenses.filter(e => e.status === "pending");
  const dates = [...new Set([...data.days, ...data.expenses].map(d => d.date))].sort();
  const rows = data.expenses.filter(e => (!date || e.date === date) && (!category || e.category === category) &&
    [e.description, e.category, names.get(e.payer_id), formatDate(e.date), formatCurrency(e.amount)].join(" ").toLowerCase().includes(query)
  ).sort((a,b) => b.date.localeCompare(a.date));

  return <Card className="overflow-hidden">
    <ExpenseError error={updateExpense.error} />
    {waiting.length > 0 && <p className="bg-amber-soft px-5 py-3 text-sm text-amber">
      Chờ xác nhận · {waiting.length} khoản · {formatCurrency(waiting.reduce((sum, e) => sum + e.amount, 0))} — chưa tính vào tổng đã chi và công nợ.
    </p>}
    <div className="flex flex-wrap items-center gap-2 p-4 sm:px-5">
      <h2 className="mr-auto text-base font-semibold">Nhật ký chi tiêu chi tiết</h2>
      <Input type="search" aria-label="Tìm khoản chi" placeholder="Tìm khoản chi" value={keyword} onChange={e => setKeyword(e.target.value)} className="w-full sm:w-40"/>
      <Select aria-label="Lọc ngày" value={date} onChange={e => setDate(e.target.value)}>
        <option value="">Tất cả các ngày</option>
        {dates.map(d => <option key={d} value={d}>{formatDate(d)}</option>)}
      </Select>
      <Select aria-label="Lọc hạng mục" value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">Tất cả hạng mục</option>
        {activityCategories.map(c => <option key={c}>{categoryTheme[c].label}</option>)}
      </Select>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-left max-lg:block lg:[&_td]:p-4 [&_th]:px-4 [&_th]:py-3">
        <thead className="bg-surface-low text-xs whitespace-nowrap text-muted max-lg:sr-only">
          <tr><th>Ngày</th><th>Hạng mục</th><th>Mô tả</th><th>Người thanh toán</th><th className="text-right">Số tiền</th><th>Trạng thái</th>{!viewer && <th>Thao tác</th>}</tr>
        </thead>
        <tbody className="max-lg:block">
          {rows.map(e => <tr key={e.id} className="border-t border-border hover:bg-canvas max-lg:grid max-lg:grid-cols-[1fr_auto] max-lg:items-center max-lg:gap-2 max-lg:p-4 lg:whitespace-nowrap">
            <td className="max-lg:text-xs max-lg:text-muted">{formatDate(e.date)}</td>
            <td className="max-lg:text-right"><Badge className={categoryTheme[toActivityCategory(e.category)].badge}>{e.category}</Badge></td>
            <td className="col-span-2 wrap-anywhere whitespace-normal max-lg:font-semibold lg:min-w-48">{e.description}</td>
            <td className="max-lg:text-xs max-lg:wrap-anywhere max-lg:text-muted">{names.get(e.payer_id)}<span className="lg:hidden"> đã ứng</span></td>
            <td className="text-right font-semibold tabular-nums">{formatCurrency(e.amount)}</td>
            <td>{viewer ? (e.status === "paid" ? <Badge tone="success">Đã thanh toán</Badge> : <Badge tone="warning">Chờ xác nhận</Badge>) : <button disabled={updateExpense.isPending} title="Đổi trạng thái xác minh" onClick={() => updateExpense.mutate({
              id: e.id, expectedVersion: e.version, patch: { status: e.status === "paid" ? "pending" : "paid" },
            })}>
              {e.status === "paid" ? <Badge tone="success">Đã thanh toán</Badge> : <Badge tone="warning">Chờ xác nhận</Badge>}
            </button>}</td>
            {!viewer && <td><div className="flex gap-4 text-muted max-lg:justify-end max-lg:gap-1 max-lg:[&>button]:p-2.5">
              <button className="hover:text-primary" aria-label={"Sửa " + e.description} onClick={() => edit?.(e)}><Pencil size={16} /></button>
              <button className="hover:text-danger" aria-label={"Xóa " + e.description} onClick={() => { removeExpense.reset(); setDeleting({ ...e }); }}><Trash2 size={16} /></button>
            </div></td>}
          </tr>)}
        </tbody>
      </table>
      {!rows.length && <p role="status" className="p-8 text-center text-muted">{data.expenses.length ? "Không tìm thấy khoản chi phù hợp với bộ lọc." : "Chưa có khoản chi nào."}
        {!!data.expenses.length && <button className="ml-2 text-primary underline" onClick={() => { setKeyword(""); setDate(""); setCategory(""); }}>Xóa bộ lọc</button>}
      </p>}
    </div>
    {!viewer && deleting && <Modal open busy={removal.busy} title="Xóa khoản chi" onClose={() => setDeleting(undefined)}>
      <p>Bạn có muốn xóa “{deleting.description}” trị giá {formatCurrency(deleting.amount)}?</p>
      <ExpenseError error={removeExpense.error} />
      <div className="mt-6 flex justify-end gap-4">
        <ModalCancel />
        <Button className="bg-danger! hover:opacity-90" disabled={removal.busy} onClick={() =>
          removeExpense.mutate(deleting, { ...removal.start(), onSuccess: () => {
            setDeleting(undefined);
            toast("Đã xóa khoản chi.");
          } })}>Xác nhận xóa</Button>
      </div>
    </Modal>}
  </Card>;
}
