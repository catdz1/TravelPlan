import Link from "next/link";
import { Compass } from "lucide-react";

export function Logo() {
  return <Link className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-primary" href="/">
    <Compass size={20}/>TravelPlan
  </Link>;
}

export function AccountLinks() {
  return <div className="flex items-center gap-3">
    <Link className="secondary-link" href="/login">Đăng nhập</Link>
    <Link className="primary-link" href="/register">Đăng ký</Link>
  </div>;
}

export function LandingHeader() {
  return <header className="sticky top-0 z-40 border-b border-border bg-header">
    <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-6">
      <Logo/><AccountLinks/>
    </div>
  </header>;
}
