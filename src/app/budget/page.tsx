"use client";

import { Screen, Loading } from "@/components/layout/Screen";
import { useTripState } from "@/hooks/useTripState";
import { budgetKpi } from "@/lib/selectors";
import { formatCurrency, formatPercent } from "@/lib/format";

export default function Page() {
  const { data } = useTripState();
  if (!data) return <Loading />;
  const kpi = budgetKpi(data);
  return <Screen section="Ngân sách" title={formatCurrency(data.trip.total_budget)}
    description="Tổng ngân sách của nhóm cho chuyến đi." badge={formatPercent(kpi.percentUsed) + " đã dùng"}
    stats={[["Đã chi", formatCurrency(kpi.totalSpent)], ["Còn lại", formatCurrency(kpi.remaining)], ["Bình quân mỗi người", formatCurrency(kpi.averagePerPerson)]]}>
    Khoản chi chờ xác nhận chứng từ vẫn được tính vào tổng chi và chia tiền.
  </Screen>;
}
