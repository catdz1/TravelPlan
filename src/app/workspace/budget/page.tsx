"use client";

import { ArrowRightLeft } from "lucide-react";
import { EmptyPanel, PageTitle } from "@/features/workspace/Empty";
import { Summary } from "@/features/budget/Summary";
import { Journal } from "@/features/budget/Journal";
import { Allocation } from "@/features/budget/Allocation";
import { budgetKpi } from "@/lib/selectors";

export default function Page() {
  const kpi = budgetKpi({ trip: { total_budget: 0 }, members: [], expenses: [] });
  return <div className="workspace-shell space-y-6 py-6">
    <PageTitle>Ngân sách chuyến đi</PageTitle>
    <Summary budget={0} count={0} kpi={kpi}/>
    <div className="grid gap-4 lg:grid-cols-[5fr_7fr]">
      <Allocation expenses={[]} percentUsed={kpi.percentUsed}/>
      <EmptyPanel title="Chia tiền nhóm" icon={ArrowRightLeft}>Chưa có giao dịch cần tất toán. Tạo chuyến đi để bắt đầu chia chi phí với nhóm.</EmptyPanel>
    </div>
    <Journal data={{ expenses: [], members: [], days: [] }}/>
  </div>;
}
