import { Select } from "@/components/ui/Select";
import { formatDate } from "@/lib/format";
import { useUiStore } from "@/store/useUiStore";
import type { Day } from "@/types/travel";

export function useDay(days: Day[]) {
  const id = useUiStore(s => s.selectedDayId);
  return days.find(d => d.id === id) ?? days[0];
}

export function DaySelect({ days }: { days: Day[] }) {
  const day = useDay(days);
  const select = useUiStore(s => s.selectDay);
  return <label className="flex flex-col gap-2">
    <span className="text-xs font-semibold">Chọn ngày</span>
    <Select value={day?.id ?? ""} onChange={e => select(e.target.value)}>
      {days.map(d => <option key={d.id} value={d.id}>Ngày {d.day_number} · {formatDate(d.date, true)}</option>)}
    </Select>
  </label>;
}
