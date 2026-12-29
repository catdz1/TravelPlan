"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Bell, ChevronDown, Compass, Plus } from "lucide-react";
import { useAuth } from "../providers/AuthProvider";
import { useTrips } from "@/hooks/useAccount";
import { tabs, workspacePath } from "@/lib/page-access";
import { useUiStore } from "@/store/useUiStore";
import { LandingHeader } from "./LandingHeader";
import { AccountMenu } from "./AccountMenu";

export function TopNavBar() {
  const path = usePathname();
  const { user } = useAuth();
  if (path === "/") return <LandingHeader/>;
  if (!user || !/^\/(workspace|trips|places|explore|favorites|invitations)(\/|$)/.test(path)) return null;
  return <WorkspaceNav path={path}/>;
}

function WorkspaceNav({ path }: { path: string }) {
  const { data, isPending, error } = useTrips();
  const params = useSearchParams();
  const place = path.startsWith("/places/");
  const routeId = path.match(/^\/trips\/([^/]+)\//)?.[1] ?? (place ? params.get("tripId") : null);
  const lastId = useUiStore(s => s.activeTripId);
  useEffect(() => {
    if (routeId) useUiStore.setState({ activeTripId: routeId });
  }, [routeId]);
  const trips = data?.trips ?? [];
  const empty = path.startsWith("/workspace/");
  const current = empty ? undefined : trips.find(t => t.id === (routeId || lastId)) ?? (!routeId ? trips[0] : undefined);
  const id = empty ? undefined : routeId ?? current?.id;
  const base = id ? "/trips/" + encodeURIComponent(id) : "/workspace";
  const active = place || path === "/favorites" ? "explore" : path.split("/").at(-1);
  const count = data?.pendingInvitationsCount ?? 0;
  const close = () => document.getElementById("trip-picker")?.hidePopover();
  return <header className="sticky top-0 z-40 border-b border-border bg-header print:hidden">
    <div className="mx-auto flex h-16 max-w-[1560px] items-center gap-5 px-5 whitespace-nowrap xl:gap-6">
      <Link href={workspacePath(trips[0]?.id)} className="flex items-center gap-2 text-xl font-bold tracking-tight text-primary">
        <Compass size={20}/>TravelPlan
      </Link>
      <nav aria-label="Điều hướng chính" className="flex h-full gap-5">
        {Object.entries(tabs).map(([key, label]) => <Link key={key} href={base + "/" + key}
          aria-current={active === key ? "page" : undefined}
          className="flex items-center border-b-2 border-transparent font-semibold text-muted hover:text-primary aria-[current=page]:border-primary aria-[current=page]:text-primary">{label}</Link>)}
      </nav>
      <div className="ml-auto flex min-w-0 items-center gap-4">
        <button aria-label="Chọn chuyến đi" popoverTarget="trip-picker" title={current?.title}
          className="flex h-10 w-56 min-w-0 items-center justify-between gap-2 rounded-lg border border-border px-3 font-medium">
          <span className="truncate">{current?.title ?? (isPending ? "Đang tải…" : error ? "Không tải được chuyến" : "Chưa có chuyến đi")}</span>
          <ChevronDown size={16} className="shrink-0"/>
        </button>
        <div popover="auto" id="trip-picker" className="top-16 right-[280px] left-auto max-h-[65vh] w-80 overflow-y-auto rounded-xl border border-border bg-card p-2 whitespace-normal text-text">
          {trips.map(t => <Link key={t.id} href={workspacePath(t.id)} onClick={close} aria-current={t.id === id ? "true" : undefined}
            className="block rounded-lg px-3 py-3 wrap-anywhere hover:bg-surface-low aria-[current=true]:font-bold aria-[current=true]:text-primary">{t.title}</Link>)}
          <Link className="flex items-center gap-2 px-3 py-3 font-semibold text-primary" href="/trips/new" onClick={close}>
            <Plus size={16}/>Tạo chuyến đi
          </Link>
        </div>
        <Link className="primary-link h-10 shrink-0" href="/trips/new"><Plus size={16}/>Tạo chuyến đi</Link>
        <Link className="relative" aria-label="Thông báo" href="/invitations"><Bell size={19}/>
          {count > 0 && <span className="absolute -top-2 -right-2 rounded-full bg-amber-soft px-1 text-xs text-amber">{count}</span>}
        </Link>
        <AccountMenu/>
      </div>
    </div>
  </header>;
}
