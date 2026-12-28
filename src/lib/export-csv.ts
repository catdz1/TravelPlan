import type { Expense, Member, TravelState } from "@/types/travel";
import { formatDate } from "./format";

function cell(value: string | number) {
  if (typeof value === "number") return String(value);
  const text = /^(?:[\t\r]|\s*[=+\-@])/.test(value) ? "'" + value : value;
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

export function downloadExpenses(data: TravelState) {
  const csv = exportCsv(data.expenses, data.members);
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "chi-tieu-" + data.trip.slug + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
