import { BrandMark } from "@/components/auth/BrandMark";
import Link from "next/link";
import { AuthLink } from "@/components/auth/AuthLink";

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return <Link href="/" className={"inline-flex items-center gap-1.5 text-xl sm:text-[22px] font-extrabold tracking-tight " + (inverse ? "text-white" : "text-primary")}>
    <BrandMark className="size-8 sm:size-9"/>
    TravelPlan
  </Link>;
}

export function LandingHeader() {
  return <header className="sticky top-0 z-40 h-13 border-b border-border bg-header">
    <div className="landing-header-inner flex h-full items-center justify-between">
      <Logo/>
      <div className="flex items-center gap-3 text-xs font-bold sm:gap-6 sm:text-sm">
        <AuthLink className="inline-flex min-h-10 items-center text-navy hover:text-primary hover:underline" href="/login">Đăng nhập</AuthLink>
        <AuthLink className="inline-flex h-10 items-center rounded-lg bg-primary px-2.5 text-white hover:bg-primary-hover sm:h-9 sm:px-4 sm:text-[13.5px]" href="/register">Đăng ký miễn phí</AuthLink>
      </div>
    </div>
  </header>;
}
