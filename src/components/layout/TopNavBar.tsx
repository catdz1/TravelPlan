"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, CircleHelp, Compass, Search, Share2 } from "lucide-react";
import { AccountMenu } from "./AccountMenu";
import { useTripState } from "@/hooks/useTripState";
import { useUiStore } from "@/store/useUiStore";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";

const tabs = [
  ["/itinerary", "Lịch trình", "Tìm hoạt động"],
  ["/explore", "Khám phá", "Tìm địa điểm"],
  ["/overview", "Tổng quan", "Tìm trong chuyến đi"],
  ["/budget", "Ngân sách", "Tìm khoản chi"],
  ["/share", "Chia sẻ", "Tìm thành viên"],
];

export function TopNavBar() {
  const pathname = usePathname();
  if (["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/complete-profile"].includes(pathname)) return null;
  return <TripNavigation pathname={pathname} />;
}

function TripNavigation({ pathname }: { pathname: string }) {
  const router = useRouter();
  const active = pathname.startsWith("/places/") ? "/explore" : pathname;
  const placeholder = tabs.find(([href]) => href === active)?.[2] ?? "Tìm kiếm";
  const query = useUiStore(s => s.globalSearchQuery);
  const setSearch = useUiStore(s => s.setSearch);
  const { data } = useTripState();
  const user = data?.members.find(m => m.is_current_user);
  const pending = data?.expenses.filter(e => e.status === "pending").length;

  function share() {
    if (pathname === "/share") window.dispatchEvent(new Event("travelplan:focus-url"));
    else router.push("/share");
  }

  return <header className="sticky top-0 z-40 border-b border-border bg-header">
    <div className="mx-auto flex h-[63px] max-w-[1600px] items-center gap-5 px-5 whitespace-nowrap min-[1400px]:gap-8 min-[1400px]:px-10">
      <Link href="/overview" className="flex items-center gap-2 text-xl font-bold tracking-tight text-primary">
        <Compass size={20} />TravelPlan
      </Link>
      <nav aria-label="Điều hướng chính" className="flex h-full gap-4 min-[1400px]:gap-7">
        {tabs.map(([href, label]) => <Link key={href} href={href} aria-current={active === href ? "page" : undefined}
          className="flex items-center border-b-2 border-transparent font-semibold text-muted hover:text-primary aria-[current=page]:border-primary aria-[current=page]:text-primary">
          {label}
        </Link>)}
      </nav>
      <div className="ml-auto flex min-w-0 items-center gap-3 min-[1400px]:gap-5">
        <label className={pathname === "/explore" ? "hidden" : "relative flex min-w-0 items-center"}>
          <Search size={16} className="absolute left-3 text-muted" />
          <Input type="search" value={query} onChange={e => setSearch(e.target.value)}
            className="w-full max-w-56 pl-9!" placeholder={placeholder} aria-label={placeholder} />
        </label>
        <Button onClick={share}><Share2 size={16} />Chia sẻ</Button>
        <button aria-label="Thông báo" popoverTarget="alerts"><Bell size={19} /></button>
        <button aria-label="Trợ giúp" popoverTarget="help"><CircleHelp size={19} /></button>
        <AccountMenu demoName={user?.name} />
      </div>
    </div>
    <div popover="auto" id="alerts" className="top-16 right-20 left-auto rounded-xl border border-border bg-card p-4">
      {pending ? `Có ${pending} chứng từ chờ nhóm xác nhận.` : "Bạn chưa có thông báo mới."}
    </div>
    <div popover="auto" id="help" className="top-16 right-10 left-auto w-72 rounded-xl border border-border bg-card p-4">
      Chọn Khám phá để xem địa điểm. Mở Chia sẻ để lấy liên kết chuyến đi.
    </div>
  </header>;
}
