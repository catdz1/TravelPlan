import { useState } from "react";
import { CalendarDays, Download, FileText, Printer } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/Checkbox";
import { SafeImage } from "@/components/ui/SafeImage";
import { downloadExpenses } from "@/lib/export-csv";
import { exportIcs } from "@/lib/export-ics";
import { budgetKpi, sharePreview } from "@/lib/selectors";
import { formatCurrency, formatDate, formatDayTitle, formatPercent, formatTime } from "@/lib/format";
import type { TravelState } from "@/types/travel";

function downloadCalendar(data: TravelState) {
  const calendar = exportIcs(data.days, data.activities);
  const href = URL.createObjectURL(new Blob([calendar], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = href;
  a.download = data.trip.slug + ".ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

export function ExportPanel({ data }: { data: TravelState }) {
  const [cost, setCost] = useState(true);
  const [notes, setNotes] = useState(false);
  const { trip, days, destinations } = sharePreview(data);
  const kpi = budgetKpi(data);
  const actions = [
    [FileText, "Xuất file PDF", "Tài liệu gọn đẹp, sẵn sàng lưu PDF", "Tải PDF", () => window.print()],
    [CalendarDays, "Xuất sang Google Calendar", "Tải file .ics để import vào Google / Apple Calendar", "Tải .ics", () => downloadCalendar(data)],
    [Download, "Báo cáo chi tiêu", "Xuất bảng chi tiêu cho Excel", "Tải CSV", () => downloadExpenses(data)],
    [Printer, "In lịch trình", "Bản in tối giản theo tùy chọn của bạn", "In ngay", () => window.print()],
  ] as const;
  return <Card className="min-w-0 p-4 sm:p-5 print:border-0 print:p-0">
    <h2 className="mb-4 flex items-center gap-2 text-base font-semibold print:hidden"><Download size={19} className="text-primary" />Xuất lịch trình</h2>
    <article aria-label="Bản xem trước" className="space-y-3 rounded-xl border border-border bg-canvas p-4 text-xs print:border-0 print:bg-card print:p-0 print:text-sm">
      <p className="font-semibold tracking-wide text-muted print:hidden">BẢN XEM TRƯỚC THU GỌN</p>
      <div className="flex items-center gap-3">
        <SafeImage src={trip.cover_image_url} alt={trip.destination} className="h-16 w-20 shrink-0 rounded-lg print:hidden" />
        <div className="min-w-0 space-y-1 wrap-anywhere">
          <h3 className="text-sm font-bold print:text-2xl">{trip.title}</h3>
          <p className="text-muted">{formatDate(trip.start_date)} – {formatDate(trip.end_date)}</p>
          <p className="font-semibold text-primary">{days.length} ngày · {destinations} điểm đến</p>
        </div>
      </div>
      <ol className="space-y-2 border-y border-border py-3 print:space-y-4">
        {days.map(day => <li key={day.id} className="break-inside-avoid">
          <div className="flex items-baseline gap-2 print:mb-2 print:font-bold">
            <span className="font-semibold wrap-anywhere text-primary">{formatDayTitle(day.day_number, day.title)}</span>
            <span className="ml-auto shrink-0 text-muted">{formatDate(day.date, true)}</span>
          </div>
          <div className="hidden print:block">
            {day.items.map(a => {
              const place = data.places.find(p => p.id === a.place_id);
              return <div className="flex gap-4 py-1" key={a.id}>
                <time>{formatTime(a.start_time)}</time>
                <div>{a.title}
                  {place && !a.title.includes(place.name) && <p className="text-xs text-muted">{place.name}</p>}
                  {notes && a.note && <p className="text-xs text-muted">{a.note}</p>}
                </div>
                {cost && <span className="ml-auto whitespace-nowrap">{formatCurrency(a.cost)}</span>}
              </div>;
            })}
          </div>
        </li>)}
      </ol>
      {cost && <section className="space-y-1 break-inside-avoid">
        <h3 className="font-bold">Ngân sách · {formatCurrency(trip.total_budget)}</h3>
        <p>Tổng chi {formatCurrency(kpi.totalSpent)} · Đã dùng {formatPercent(kpi.percentUsed)}</p>
        <p className="font-semibold text-primary">Còn lại {formatCurrency(kpi.remaining)}</p>
      </section>}
      {notes && <section className="space-y-1"><h3 className="font-bold">Ghi chú cá nhân</h3>
        {data.notes.map(n => <p className="wrap-anywhere whitespace-pre-line" key={n.id}>• {n.content}</p>)}
        {!data.notes.length && <p>Chưa có ghi chú.</p>}
      </section>}
    </article>
    <div className="mt-4 space-y-2.5 print:hidden">
      <label className="flex items-center gap-2"><Checkbox checked={cost} onChange={e => setCost(e.target.checked)} />Bao gồm chi phí &amp; bảng ngân sách</label>
      <label className="flex items-center gap-2"><Checkbox checked={notes} onChange={e => setNotes(e.target.checked)} />Bao gồm ghi chú cá nhân</label>
      {actions.map(([Icon, title, description, label, run]) => <div key={label} className="flex items-center gap-2 rounded-xl border border-border p-2.5 sm:gap-3">
        <span className="rounded-lg bg-primary-soft p-2 text-primary"><Icon size={19} /></span>
        <div className="mr-auto min-w-0 text-[13px] wrap-anywhere"><strong>{title}</strong><p className="mt-0.5 text-xs leading-4 text-muted">{description}</p></div>
        <button onClick={run} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold whitespace-nowrap text-primary hover:bg-primary-soft">{label}</button>
      </div>)}
    </div>
  </Card>;
}
