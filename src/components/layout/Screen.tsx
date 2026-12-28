import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, MapPin } from "lucide-react";
import { Badge } from "../ui/Badge";
import { Card } from "../ui/Card";

export function Loading() {
  return <p role="status" className="p-12 text-center text-muted">Đang tải chuyến đi…</p>;
}

export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="inline-flex items-center gap-2 font-semibold text-primary hover:underline">
    {children}<ArrowRight size={16} />
  </Link>;
}

interface ScreenProps {
  title: string;
  section: string;
  description: string;
  badge?: string;
  stats: [string, ReactNode][];
  children?: ReactNode;
}

export function Screen({ title, section, description, badge, stats, children }: ScreenProps) {
  return <div className="mx-auto max-w-5xl px-8 py-12">
    <Card className="overflow-hidden">
      <div className="relative isolate overflow-hidden bg-primary-soft px-9 py-8">
        <svg aria-hidden viewBox="0 0 320 160" className="absolute right-0 bottom-0 -z-10 h-44 text-primary max-lg:hidden" fill="none">
          <circle cx="238" cy="59" r="38" className="fill-amber-soft" />
          <path d="M0 160 138 69Q146 63 155 70L320 160" className="fill-blue-soft" />
          <path d="M75 160 250 89Q266 82 278 88L320 108V160" className="fill-mint-soft" />
          <path d="M121 160Q155 119 232 118T320 84V160" fill="currentColor" />
          <path d="M26 113C48 15 158 110 175 40" stroke="currentColor" strokeDasharray="4 5" strokeWidth="1.5" />
          <circle cx="175" cy="40" r="5" fill="currentColor" />
        </svg>
        <div className="mb-4 flex items-center gap-2 font-semibold text-primary"><MapPin size={17} />{section}</div>
        <div className="flex flex-wrap items-center gap-3 lg:max-w-[68%]">
          <h1 className="text-[26px] leading-tight font-bold">{title}</h1>
          {badge && <Badge>{badge}</Badge>}
        </div>
        <p className="mt-3 leading-6 text-muted lg:max-w-[62%]">{description}</p>
      </div>
      <dl className="flex divide-x divide-border py-7">
        {stats.map(([name, value]) => <div key={name} className="flex-1 px-9">
          <dt className="text-muted">{name}</dt>
          <dd className="mt-2 text-lg font-semibold tabular-nums">{value}</dd>
        </div>)}
      </dl>
      {children && <div className="border-t border-border px-9 py-5 text-muted">{children}</div>}
    </Card>
  </div>;
}
