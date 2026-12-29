import Link from "next/link";
import { CalendarDays, Map, Route, ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { NewTrip } from "@/features/workspace/Empty";

export default function Page() {
  return <div className="mx-auto flex h-[calc(100dvh-64px)] min-h-[570px] max-w-[1560px] flex-col gap-5 p-6">
    <h1 className="text-[26px] font-bold">Lịch trình</h1>
    <div className="grid flex-1 grid-cols-[5fr_6fr] gap-5">
      <Card className="flex flex-col">
        <h2 className="flex items-center gap-2 border-b border-border p-5 text-base font-semibold">
          <CalendarDays size={19} className="text-primary"/>Lịch trình theo ngày
        </h2>
        <div className="m-auto flex max-w-sm flex-col items-center gap-4 px-6 pb-12 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary"><Route size={20}/></span>
          <h3 className="text-xl font-bold">Chưa có chuyến đi nào</h3>
          <p className="leading-6 text-muted">Tạo chuyến đi để chọn ngày, sắp xếp hoạt động và xem đường đi trên bản đồ.</p>
          <NewTrip/>
          <Link href="/workspace/explore" className="flex items-center gap-2 font-semibold text-primary hover:underline">Khám phá địa điểm <ArrowRight size={16}/></Link>
        </div>
      </Card>
      <Card className="flex flex-col overflow-hidden">
        <h2 className="flex items-center gap-2 border-b border-border p-5 text-base font-semibold"><Map size={19} className="text-primary"/>Bản đồ hành trình</h2>
        <div className="grid flex-1 place-content-center justify-items-center gap-3 bg-surface-low pb-12 text-muted">
          <span className="grid size-14 place-items-center rounded-full bg-card"><Map size={20}/></span>
          <p>Bản đồ sẽ hiển thị khi bạn thêm địa điểm.</p>
        </div>
      </Card>
    </div>
  </div>;
}
