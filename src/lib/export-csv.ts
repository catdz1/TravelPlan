import type { Expense, Member } from "@/types/travel";
import { formatDate } from "./format";

function cell(value: string | number) {
  if (typeof value === "number") return String(value);
  const text = /^\s*[=+\-@]/.test(value) ? "'" + value : value;
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function exportCsv(expenses: Expense[], members: Member[]) {
  const names = new Map(members.map(m => [m.id, m.name]));
  const rows = [
    ["Ngày", "Hạng mục", "Nội dung", "Người ứng", "Số tiền (đ)", "Trạng thái"],
    ...expenses.map(e => [formatDate(e.date), e.category, e.description, names.get(e.payer_id) ?? e.payer_id,
      e.amount, e.status === "paid" ? "Đã thanh toán" : "Chờ xác nhận"]),
  ];
  return "\uFEFF" + rows.map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
