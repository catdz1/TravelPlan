import type { LucideIcon } from "lucide-react";
import { Plus } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";

export function NewTrip() {
  return <Link className="primary-link h-10" href="/trips/new"><Plus size={17}/>Tạo chuyến đi</Link>;
}

export function PageTitle({ children }: { children: string }) {
  return <div className="flex items-center justify-between">
    <h1 className="text-[26px] font-bold">{children}</h1>
    <NewTrip/>
  </div>;
}

export function EmptyPanel({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: string }) {
  return <Card className="flex min-h-52 flex-col p-6">
    <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon size={19} className="text-primary"/>{title}</h2>
    <p className="m-auto max-w-sm p-6 text-center leading-6 text-muted">{children}</p>
  </Card>;
}
