import { BrandMark } from "@/components/auth/BrandMark";
import Link from "next/link";
import { AuthLink } from "@/components/auth/AuthLink";

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return <Link href="/" className={"inline-flex items-center gap-2.5 text-[clamp(32px,2.35vw,36px)] max-sm:text-xl font-extrabold tracking-tight " + (inverse ? "text-white" : "text-primary")}>
    <BrandMark className="size-9 sm:size-[54px]"/>
    TravelPlan
  </Link>;
}

export function LandingHeader() {
  return <header className="sticky top-0 z-40 flex h-20 items-center justify-between border-b border-border bg-header px-3 sm:px-8 xl:px-16">
    <Logo/>
    <div className="flex items-center gap-3 text-xs font-bold sm:gap-9 sm:text-lg">
      <AuthLink className="text-navy hover:text-primary hover:underline" href="/login">Đăng nhập</AuthLink>
      <AuthLink className="inline-flex h-12 items-center rounded-[10px] bg-primary px-3 text-white hover:bg-primary-hover sm:px-6" href="/register">Đăng ký miễn phí</AuthLink>
    </div>
  </header>;
}
