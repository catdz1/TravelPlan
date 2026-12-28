"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Bell, CircleHelp, Compass, Plus, Share2, ArrowLeft } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../providers/AuthProvider";
import { useTrips } from "@/hooks/useAccount";
import { useUiStore } from "@/store/useUiStore";
import { resetDemoCart } from "@/features/explore/useCart";
import { resetTrip } from "@/services/tripService";
import { slug } from "@/lib/validation/trip";
import { AccountMenu } from "./AccountMenu";
import { Button } from "../ui/Button";
import { Modal } from "../ui/Modal";
import { Input } from "../ui/Input";

const tabs = [["itinerary", "Lịch trình"], ["explore", "Khám phá"], ["overview", "Tổng quan"], ["budget", "Ngân sách"], ["share", "Chia sẻ"]];
const guest = [["/", "Trang chủ"], ["/explore", "Khám phá"], ["/templates/" + slug, "Lịch trình mẫu"], ["/demo/itinerary", "Dùng thử"]];
const account = [["/dashboard", "Chuyến đi của tôi"], ["/explore", "Khám phá"], ["/favorites", "Đã lưu"]];

function DemoBanner() {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  async function reset() {
    await resetTrip();
    resetDemoCart();
    useUiStore.setState({ selectedDayId: null, globalSearchQuery: "" });
    await client.invalidateQueries({ queryKey: ["demo"] });
    setOpen(false);
    useUiStore.getState().toast("Đã khôi phục dữ liệu mẫu.");
  }
  return <div className="flex flex-wrap items-center justify-center gap-5 bg-primary-soft px-4 py-2 text-xs text-primary">
    <p>Bạn đang trải nghiệm chuyến đi mẫu. Các thay đổi chỉ được lưu trên trình duyệt này.</p>
    <Link href={"/trips/new?template=" + slug} className="primary-link">Tạo chuyến đi của tôi</Link>
    <button className="font-semibold underline" onClick={() => setOpen(true)}>Khôi phục dữ liệu mẫu</button>
    {open && <Modal open title="Khôi phục dữ liệu mẫu" onClose={() => setOpen(false)}>
      <p>Thay thế mọi thay đổi trong bản dùng thử trên trình duyệt này?</p>
      <div className="mt-5 flex justify-end gap-5"><button onClick={() => setOpen(false)}>Hủy</button>
        <Button onClick={reset}>Xác nhận khôi phục</Button></div>
    </Modal>}
  </div>;
}

export function TopNavBar() {
  const path = usePathname();
  const params = useSearchParams();
  const { user } = useAuth();
  const { data } = useTrips();
  const count = data?.pendingInvitationsCount ?? 0;
  const search = useUiStore(s => s.globalSearchQuery);
  const setSearch = useUiStore(s => s.setSearch);
  if (["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/complete-profile"].includes(path)) return null;
  const place = path.startsWith("/places/");
  const demo = path.startsWith("/demo/") || (place && params.get("mode") === "demo");
  const id = path.match(/^\/trips\/([^/]+)\//)?.[1] ?? (place ? params.get("tripId") : null);
  const base = demo ? "/demo" : id ? "/trips/" + encodeURIComponent(id) : "";
  const links = base ? tabs.map(([key, title]) => [base + "/" + key, title]) : user ? account : guest;
  const active = place ? base + "/explore" : path;
  return <header className="sticky top-0 z-40 border-b border-border bg-header">
    <div className="mx-auto flex h-16 max-w-[1560px] items-center gap-6 px-6 whitespace-nowrap">
      {id && !demo ? <Link href="/dashboard" className="flex items-center gap-2 font-bold text-primary"><ArrowLeft size={17}/>Chuyến đi của tôi</Link> :
        <Link href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight text-primary"><Compass size={20}/>TravelPlan</Link>}
      <nav aria-label="Điều hướng chính" className="flex h-full gap-5">
        {links.map(([url, title]) => <Link key={url} href={url} aria-current={active === url ? "page" : undefined}
          className="flex items-center border-b-2 border-transparent font-semibold text-muted hover:text-primary aria-[current=page]:border-primary aria-[current=page]:text-primary">{title}</Link>)}
      </nav>
      <div className="ml-auto flex min-w-0 items-center gap-4">
        {base && !active.endsWith("/explore") && <Input type="search" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Tìm trong chuyến đi" aria-label="Tìm trong chuyến đi" className="w-44" />}
        {user ? <>
          {base ? <Link className="primary-link" href={base + "/share"} onClick={() => {
            if (path === "/demo/share") window.dispatchEvent(new Event("travelplan:focus-url"));
          }}><Share2 size={16}/>Chia sẻ</Link> :
            <Link className="primary-link" href="/trips/new"><Plus size={16}/>Tạo chuyến đi</Link>}
          <button className="relative" aria-label="Thông báo" popoverTarget="alerts"><Bell size={19}/>
            {count > 0 && <span className="absolute -top-2 -right-2 rounded-full bg-amber-soft px-1 text-xs text-amber">{count}</span>}
          </button>
          {base && <button aria-label="Trợ giúp" popoverTarget="help"><CircleHelp size={19}/></button>}
          <AccountMenu />
        </> : <><Link className="secondary-link" href="/login">Đăng nhập</Link><Link className="primary-link" href="/register">Đăng ký</Link></>}
      </div>
    </div>
    {demo && <DemoBanner />}
    <div popover="auto" id="alerts" className="top-16 right-20 left-auto rounded-xl border border-border bg-card p-4">
      {count ? "Bạn có " + count + " lời mời. Xử lý lời mời sẽ mở ở PR 4." : "Bạn chưa có thông báo mới."}
    </div>
    <div popover="auto" id="help" className="top-16 right-10 left-auto w-72 rounded-xl border border-border bg-card p-4">
      Chọn Khám phá để tìm địa điểm. Mở Lịch trình để xem từng ngày.
    </div>
  </header>;
}
