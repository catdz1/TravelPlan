import { ApiError } from "@/services/api";
import { formatCurrency } from "@/lib/format";
import { MAX_EXPENSE_DESCRIPTION } from "@/lib/validation/limits";
import { useRef } from "react";
import { ExpenseError } from "./ExpenseError";
import { participants, amountSchema, withinTripLimit, totalLimitMessage } from "@/lib/validation/collab";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { FormActions, FormField } from "@/components/ui/FormField";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/Checkbox";
import { Modal, useModalSubmission } from "@/components/ui/Modal";
import { nextTimestamp, replaceExpenseSession, type PendingExpense } from "@/lib/pending-expense-store";
import { useBudgetMutations } from "@/hooks/useBudgetMutations";
import { useUiStore } from "@/store/useUiStore";
import { activityCategories, toExpenseCategory } from "@/lib/category-theme";
import type { Expense, Member } from "@/types/travel";

const categories = activityCategories.map(toExpenseCategory);
const schema = z.object({
  date: z.iso.date("Vui lòng chọn ngày."),
  category: z.enum(categories, "Chọn hạng mục."),
  description: z.string().trim().min(1, "Nhập mô tả khoản chi.").max(MAX_EXPENSE_DESCRIPTION, `Mô tả tối đa ${MAX_EXPENSE_DESCRIPTION} ký tự.`),
  payer_id: z.string().min(1, "Chọn người thanh toán."),
  amount: amountSchema,
  status: z.enum(["paid", "pending"]),
  participant_ids: participants,
});

export function ExpenseDialog({ draft, storageKey, expense, date, members, expenses, onClose }: {
  draft?: PendingExpense; storageKey?: string;
  expense?: Expense; expenses: Expense[]; date: string; members: Member[]; onClose: () => void;
}) {
  const { addExpense, updateExpense } = useBudgetMutations();
  const sending = useRef(false);
  const session = useRef<PendingExpense | undefined>(draft);
  const toast = useUiStore(s => s.toast);
  const { control, register, getValues, handleSubmit, setError, formState: { errors, isDirty } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: expense ?? draft?.draft ?? {
      date, category: categories[0], payer_id: members.find(m => m.is_current_user)?.id ?? members[0]?.id,
      status: "paid", participant_ids: members.map(m => m.id),
    },
  });
  function keepEdits() {
    const current = session.current;
    if (!current || sending.current) return;
    const values = schema.safeParse(getValues());
    // Giữ khóa của lần gửi gốc để phân biệt chỉnh sửa với gửi lại cùng nội dung.
    if (values.success) replaceExpenseSession(storageKey, session, {
      ...current, draft: values.data, updatedAt: nextTimestamp(current),
    });
  }
  const deleted = draft?.phase === "create" && draft.sourceDeleted;
  function discardDraft() {
    if (!draft || (draft.phase !== "patch" && !deleted) || sending.current) return;
    if (!window.confirm("Bỏ nội dung sửa trên thiết bị này? Dữ liệu trên máy chủ sẽ không thay đổi. Không thể hoàn tác việc bỏ bản nháp.")) return;
    if (replaceExpenseSession(storageKey, session)) onClose();
    else toast("Bản nháp đã thay đổi. Vui lòng tải lại.", "error");
  }
  const onSuccess = () => {
    toast(expense ? "Đã cập nhật khoản chi." : "Đã thêm khoản chi.");
    onClose();
  };
  const { busy: pending, start } = useModalSubmission();
  const conflict = updateExpense.error instanceof ApiError && updateExpense.error.status === 409;
  const latest = conflict && expenses.find(e => e.id === expense?.id);
  const close = () => { if (!sending.current) onClose(); };
  return <Modal open busy={pending} title={expense ? "Sửa khoản chi" : "Thêm khoản chi"} onClose={close}>
    <form noValidate onChange={keepEdits} className="space-y-4" onSubmit={event => handleSubmit(patch => {
      if (sending.current) return;
      const others = expenses.reduce((sum, e) => e.id === expense?.id ? sum : sum + e.amount, 0);
      if (!draft && (!expense || patch.amount > expense.amount) && !withinTripLimit(others, patch.amount)) {
        setError("amount", { message: totalLimitMessage });
        return;
      }
      if (deleted && !window.confirm("Khoản chi trước đã bị xóa. Bạn muốn tạo khoản chi mới từ bản nháp này?")) return;
      sending.current = true;
      const callbacks = { onSuccess, ...start(() => { sending.current = false; }) };
      if (expense) updateExpense.mutate({ id: expense.id, expectedVersion: expense.version, patch }, callbacks);
      else addExpense.mutate({ input: patch, session }, callbacks);
    })(event)}>
      {draft && <p className="text-sm text-amber">{draft.phase === "patch" || deleted
        ? <>{deleted ? "Khoản chi trước đã bị xóa. Bạn có thể tạo khoản mới hoặc bỏ bản nháp." : "Lần lưu tiếp theo chỉ sửa khoản chi đã tạo."}{" "}
          <button type="button" disabled={addExpense.isPending} onClick={discardDraft} className="font-semibold underline">Bỏ bản nháp</button>
        </>
        : "Chưa xác nhận được lần gửi trước. Khi lưu, ứng dụng sẽ đối chiếu bản nháp này với máy chủ."}</p>}
      <div className="grid grid-cols-2 gap-4">
        <FormField label="Ngày" error={errors.date?.message}><Input type="date" {...register("date")} /></FormField>
        <FormField label="Hạng mục" error={errors.category?.message}>
          <Select {...register("category")}>{categories.map(c => <option key={c}>{c}</option>)}</Select>
        </FormField>
      </div>
      <FormField label="Mô tả" error={errors.description?.message}>
        <Input placeholder="Nhập nội dung khoản chi" {...register("description")} />
      </FormField>
      <div className="grid grid-cols-2 gap-4">
        <FormField label="Người thanh toán" error={errors.payer_id?.message}>
          <Select {...register("payer_id")}>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</Select>
        </FormField>
        <FormField label="Số tiền (đ)" error={errors.amount?.message}>
          <Input type="number" min={1} {...register("amount", { valueAsNumber: true })} />
        </FormField>
      </div>
      <FormField label="Trạng thái">
        <Select {...register("status")}><option value="paid">Đã thanh toán</option><option value="pending">Chờ xác nhận</option></Select>
      </FormField>
      <fieldset aria-invalid={!!errors.participant_ids} aria-describedby={errors.participant_ids ? "split-error" : undefined}>
        <legend className="font-semibold">Người cùng chia</legend>
        <p className="my-2 text-xs text-muted">Chọn ít nhất một thành viên đã tham gia.</p>
        <Controller name="participant_ids" control={control} render={({ field }) =>
          <div className="grid grid-cols-2 gap-3">
            {members.map(m => <label key={m.id} className="flex items-center gap-2">
              <Checkbox checked={field.value.includes(m.id)} onChange={e => field.onChange(e.target.checked
                ? [...field.value, m.id] : field.value.filter(id => id !== m.id))}/>{m.name}
            </label>)}
          </div>}/>
        {errors.participant_ids && <p id="split-error" role="alert" className="text-danger">{errors.participant_ids.message}</p>}
      </fieldset>
      {!pending && (draft || isDirty) && <p role="status" className="text-xs text-amber">Bản nháp chưa lưu</p>}
      {latest && latest.version !== expense?.version && <p className="text-sm wrap-anywhere">
        Bản máy chủ · {latest.description} · {formatCurrency(latest.amount)}. Bản nháp vẫn ở trên. Đóng và mở lại để sửa bản mới.
      </p>}
      <ExpenseError inForm error={updateExpense.error ?? addExpense.error} />
      <FormActions pending={pending} />
    </form>
  </Modal>;
}
