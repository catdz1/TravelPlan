import { CalendarDays, Users, ListChecks, NotebookPen, MapPin } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { EmptyPanel, PageTitle } from "@/features/workspace/Empty";

export default function Page() {
  const stats = [[CalendarDays, "ngày"], [MapPin, "hoạt động"], [Users, "thành viên"]] as const;
  return <div className="workspace-shell space-y-7 py-8">
    <PageTitle>Tổng quan chuyến đi</PageTitle>
    <div className="grid grid-cols-3 gap-5">
      {stats.map(([Icon, label]) =>
        <Card key={label} className="flex items-center gap-4 p-6">
          <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary"><Icon size={20}/></span>
          <strong className="text-xl">0 {label}</strong>
        </Card>)}
    </div>
    <div className="grid grid-cols-2 gap-5">
      <EmptyPanel title="Ghi chú chuyến đi" icon={NotebookPen}>Chưa có ghi chú. Tạo chuyến đi để ghi lại những điều cần nhớ.</EmptyPanel>
      <EmptyPanel title="Danh sách đồ cần mang" icon={ListChecks}>Chưa có vật dụng nào trong danh sách.</EmptyPanel>
    </div>
  </div>;
}
