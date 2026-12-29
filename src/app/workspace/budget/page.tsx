"use client";

import { ArrowRightLeft } from "lucide-react";
import { EmptyPanel, PageTitle } from "@/features/workspace/Empty";
import { Summary } from "@/features/budget/Summary";
import { Journal } from "@/features/budget/Journal";
import { Allocation } from "@/features/budget/Allocation";
import { budgetKpi } from "@/lib/selectors";

export default function Page() {
  const kpi = budgetKpi({ trip: { total_budget: 0 }, members: [], expenses: [] });
  return <div className="mx-auto max-w-[1440px] space-y-6 p-6">
    <PageTitle>Quản lý Ngân sách Chi tiết</PageTitle>
    <Summary budget={0} count={0} kpi={kpi}/>
    <div className="grid grid-cols-[5fr_7fr] gap-5">
      <Allocation expenses={[]} percentUsed={kpi.percentUsed}/>
      <EmptyPanel title="Chia tiền nhóm" icon={ArrowRightLeft}>Chưa có giao dịch cần tất toán. Tạo chuyến đi để bắt đầu chia chi phí với nhóm.</EmptyPanel>
    </div>
    <Journal data={{ expenses: [], members: [], days: [] }}/>
  </div>;
}
