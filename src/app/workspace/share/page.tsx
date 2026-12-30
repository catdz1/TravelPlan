import { Users, Link2, Download, CalendarDays, Printer, FileText } from "lucide-react";
import { EmptyPanel, PageTitle } from "@/features/workspace/Empty";
import { Card } from "@/components/ui/Card";

export default function Page() {
  const files = [[CalendarDays, "Lịch (.ics)"], [FileText, "Báo cáo chi tiêu (CSV)"], [Printer, "In / Lưu PDF"]] as const;
  return <div className="workspace-shell space-y-7 py-8">
    <PageTitle>Chia sẻ &amp; Cộng tác</PageTitle>
    <div className="grid grid-cols-[7fr_5fr] gap-5">
      <div className="space-y-5">
        <EmptyPanel title="Liên kết chia sẻ chuyến đi" icon={Link2}>Tạo chuyến đi để bật chia sẻ lịch trình công khai.</EmptyPanel>
        <EmptyPanel title="Thành viên tham gia" icon={Users}>Bạn có thể mời thành viên và phân quyền sau khi tạo chuyến đi.</EmptyPanel>
      </div>
      <Card className="space-y-5 p-6">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Download size={19} className="text-primary"/>Xuất lịch trình</h2>
        <p className="rounded-xl bg-surface-low px-5 py-12 text-center text-muted">Chưa có lịch trình để xuất.</p>
        {files.map(([Icon, title]) => <button key={title} disabled className="secondary-link w-full cursor-not-allowed opacity-60"><Icon size={17}/>{title}</button>)}
      </Card>
    </div>
  </div>;
}
