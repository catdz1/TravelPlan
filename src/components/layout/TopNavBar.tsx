"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Bell, CircleHelp, Compass, Plus, Share2, ArrowLeft } from "lucide-react";
import { useAuth } from "../providers/AuthProvider";
import { useTrips } from "@/hooks/useAccount";
import { useUiStore } from "@/store/useUiStore";
import { LandingHeader } from "./LandingHeader";
import { AccountMenu } from "./AccountMenu";
import { Input } from "../ui/Input";

const tabs = [["itinerary", "Lịch trình"], ["explore", "Khám phá"], ["overview", "Tổng quan"], ["budget", "Ngân sách"], ["share", "Chia sẻ"]];
const account = [["/dashboard", "Chuyến đi của tôi"], ["/explore", "Khám phá"], ["/favorites", "Đã lưu"]];

export function TopNavBar() {
  const path = usePathname();
  const params = useSearchParams();
  const { user } = useAuth();
  const shared = path === "/s" || path.startsWith("/s/");
  const { data } = useTrips(!shared && path !== "/");
  const count = data?.pendingInvitationsCount ?? 0;
  const search = useUiStore(s => s.globalSearchQuery);
  const setSearch = useUiStore(s => s.setSearch);
  if (path === "/") return <LandingHeader/>;
  if (!user || shared || ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/complete-profile"].includes(path)) return null;
  const place = path.startsWith("/places/");
  const id = path.match(/^\/trips\/([^/]+)\//)?.[1] ?? (place ? params.get("tripId") : null);
  const base = id ? "/trips/" + encodeURIComponent(id) : "";
  const links = base ? tabs.map(([key, title]) => [base + "/" + key, title]) : account;
  const active = place ? base + "/explore" : path;
  return <header className="sticky top-0 z-40 border-b border-border bg-header">
    <div className="mx-auto flex h-16 max-w-[1560px] items-center gap-6 px-6 whitespace-nowrap">
      {id ? <Link href="/dashboard" className="flex items-center gap-2 font-bold text-primary"><ArrowLeft size={17}/>Chuyến đi của tôi</Link> :
        <Link href="/dashboard" className="flex items-center gap-2 text-xl font-bold tracking-tight text-primary"><Compass size={20}/>TravelPlan</Link>}
      <nav aria-label="Điều hướng chính" className="flex h-full gap-5">
        {links.map(([url, title]) => <Link key={url} href={url} aria-current={active === url ? "page" : undefined}
          className="flex items-center border-b-2 border-transparent font-semibold text-muted hover:text-primary aria-[current=page]:border-primary aria-[current=page]:text-primary">{title}</Link>)}
      </nav>
      <div className="ml-auto flex min-w-0 items-center gap-4">
        {base && !active.endsWith("/explore") && <Input type="search" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Tìm trong chuyến đi" aria-label="Tìm trong chuyến đi" className="w-44" />}
        {base ? <Link className="primary-link" href={base + "/share"} onClick={() => {
          if (path === base + "/share") window.dispatchEvent(new Event("travelplan:focus-url"));
        }}><Share2 size={16}/>Chia sẻ</Link> :
          <Link className="primary-link" href="/trips/new"><Plus size={16}/>Tạo chuyến đi</Link>}
        <Link className="relative" aria-label="Thông báo" href="/invitations"><Bell size={19}/>
          {count > 0 && <span className="absolute -top-2 -right-2 rounded-full bg-amber-soft px-1 text-xs text-amber">{count}</span>}
        </Link>
        {base && <button aria-label="Trợ giúp" popoverTarget="help"><CircleHelp size={19}/></button>}
        <AccountMenu />
      </div>
    </div>
    <div popover="auto" id="help" className="top-16 right-10 left-auto w-72 rounded-xl border border-border bg-card p-4">
      Chọn Khám phá để tìm địa điểm. Mở Lịch trình để xem từng ngày.
    </div>
  </header>;
}
