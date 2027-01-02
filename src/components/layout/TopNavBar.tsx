"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Bell, ChevronDown, Map, Menu, Plus, Briefcase } from "lucide-react";
import { BrandMark } from "@/components/auth/BrandMark";
import { useAuth } from "../providers/AuthProvider";
import { SafeImage } from "../ui/SafeImage";
import { VerificationNotice } from "@/features/workspace/VerificationNotice";
import { useRememberTrip, useTrips } from "@/hooks/useAccount";
import { formatDate } from "@/lib/format";
import { tabs, workspacePath, type WorkspaceTab } from "@/lib/page-access";
import { covers } from "@/lib/validation/trip";
import { LandingHeader } from "./LandingHeader";
import { AccountMenu } from "./AccountMenu";

const tabKeys = Object.keys(tabs) as WorkspaceTab[];
const statuses = { upcoming: "Sắp diễn ra", ongoing: "Đang diễn ra", completed: "Đã kết thúc" };

// Phiên có thể tải xong trước khi React hydrate riêng phần navbar.
// Lần hydrate đầu phải khớp HTML chưa có phiên từ máy chủ.
const subscribe = () => () => {};

export function TopNavBar() {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const path = usePathname();
  const { user } = useAuth();
  if (path === "/") return <LandingHeader/>;
  if (!/^\/(workspace|trips|places|explore|favorites|invitations)(\/|$)/.test(path)) return null;
  if (!hydrated || !user) return <div aria-hidden="true" className="h-16 bg-header" />;
  return <>
    <WorkspaceNav path={path}/>
    {user.email && !user.emailVerifiedAt && path !== "/workspace/itinerary" && path !== "/trips/new" &&
      <div className="workspace-shell pt-4 print:hidden"><VerificationNotice/></div>}
  </>;
}

function WorkspaceNav({ path }: { path: string }) {
  const { data, isPending, error, refetch } = useTrips();
  const params = useSearchParams();
  const place = path.startsWith("/places/");
  const routeId = path.match(/^\/trips\/([^/]+)\//)?.[1] ?? (place ? params.get("tripId") : null);
  const trips = data?.trips ?? [];
  const empty = path.startsWith("/workspace/");
  const current = empty ? undefined : trips.find(t => t.id === (routeId || data?.lastTripId)) ?? (!routeId ? trips[0] : undefined);
  useRememberTrip(routeId ? current?.id : undefined);
  const id = empty ? undefined : routeId ?? current?.id;
  const active = place || path === "/favorites" ? "explore" : tabKeys.find(key => path.endsWith("/" + key));
  const count = data?.pendingInvitationsCount ?? 0;
  const close = () => document.getElementById("trip-picker")?.hidePopover();
  const placeholder = isPending ? "Đang tải…" : error ? "Không tải được chuyến" : "Chưa có chuyến đi";
  const links = tabKeys.map(key => <Link key={key} href={workspacePath(id, key)} prefetch={key === "budget" ? false : null}
    onClick={() => document.getElementById("mobile-tabs")?.hidePopover()}
    aria-current={active === key ? "page" : undefined}
    className="flex items-center border-b-2 border-transparent py-3 font-semibold text-muted hover:text-primary aria-[current=page]:border-primary aria-[current=page]:text-primary">
    {tabs[key]}
  </Link>);
  return <header className="sticky top-0 z-40 h-16 border-b border-border bg-header print:hidden">
    <div className="workspace-shell flex h-full items-center gap-2 whitespace-nowrap sm:gap-4 xl:gap-8">
      <button className="grid size-9 shrink-0 place-items-center lg:hidden" popoverTarget="mobile-tabs" aria-label="Mở điều hướng"><Menu size={20}/></button>
      <nav popover="auto" id="mobile-tabs" aria-label="Điều hướng trên điện thoại"
        className="top-16 left-4 w-52 rounded-xl border border-border bg-card px-5 py-2 shadow-sm lg:hidden">{links}</nav>
      <Link href={workspacePath(current?.id)} className="flex items-center gap-1.5 text-lg font-extrabold tracking-tight text-primary sm:text-xl">
        <BrandMark className="size-8"/><span className="max-[360px]:sr-only">TravelPlan</span>
      </Link>
      <nav aria-label="Điều hướng chính" className="hidden h-full gap-4 lg:flex xl:gap-6">{links}</nav>
      <div className="ml-auto flex min-w-0 items-center gap-1 sm:gap-3 xl:gap-4">
        <button aria-label="Chọn chuyến đi" popoverTarget="trip-picker" title={current?.title ?? placeholder}
          className="flex h-10 min-w-0 items-center justify-between gap-2 rounded-lg font-medium sm:w-52 sm:border sm:border-border sm:px-3 xl:w-68">
          <Briefcase size={18} className="w-9 shrink-0 sm:hidden"/>
          <span className="max-sm:sr-only sm:truncate">{current?.title ?? placeholder}</span>
          <ChevronDown size={16} className="hidden shrink-0 sm:block"/>
        </button>
        <div popover="auto" id="trip-picker" className="top-16 right-4 left-auto max-h-[65vh] w-[min(380px,calc(100%-32px))] overflow-y-auto rounded-xl border border-border bg-card p-2 whitespace-normal text-text shadow-md sm:right-[max(264px,calc(50%-408px))]">
          {error && <p role="alert" className="p-3 text-danger">Không tải được chuyến. <button className="underline" onClick={() => void refetch()}>Thử lại</button></p>}
          {!error && !trips.length && <p className="p-3 font-medium text-muted">{placeholder}</p>}
          {trips.map(t => <Link key={t.id} href={workspacePath(t.id, active)} onClick={close} aria-current={t.id === id ? "true" : undefined}
            className="flex items-center gap-3 rounded-lg p-2 hover:bg-surface-low aria-[current=true]:bg-primary-soft aria-[current=true]:text-primary">
            <SafeImage src={covers.includes(t.cover_image_url) ? t.cover_image_url : undefined} alt={t.destination ?? ""}
              className="h-12 w-14 shrink-0 rounded-lg" fallback={<Map size={20}/>}/>
            <span className="min-w-0">
              <span className="block truncate font-bold" title={t.title}>{t.title}</span>
              <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink">
                {t.start_date && t.end_date && <span>{formatDate(t.start_date)} – {formatDate(t.end_date)}</span>}
                {t.status && <span className="rounded-full bg-card px-2 py-1 font-semibold text-primary">{statuses[t.status]}</span>}
              </span>
            </span>
          </Link>)}
          <Link className="mt-1 flex items-center gap-2 border-t border-border px-3 py-3 font-semibold text-primary" href="/trips/new" onClick={close}>
            <Plus size={16}/>Tạo chuyến đi
          </Link>
        </div>
        <Link className="primary-link h-9 shrink-0 px-2.5 sm:h-10 sm:px-4" href="/trips/new">
          <Plus size={16}/><span className="max-sm:sr-only">Tạo chuyến đi</span>
        </Link>
        <Link className="relative grid size-9 shrink-0 place-items-center" aria-label="Thông báo" href="/invitations"><Bell size={19}/>
          {count > 0 && <span className="absolute -top-1 right-0 rounded-full bg-amber-soft px-1 text-xs text-amber">{count}</span>}
        </Link>
        <AccountMenu/>
      </div>
    </div>
  </header>;
}
