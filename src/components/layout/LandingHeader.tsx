import Link from "next/link";

export function Logo({ inverse = false }: { inverse?: boolean }) {
  return <Link href="/" className={"inline-flex items-center gap-2.5 text-[clamp(32px,2.35vw,36px)] max-sm:text-xl font-extrabold tracking-tight " + (inverse ? "text-white" : "text-primary")}>
    <svg viewBox="0 0 56 56" aria-hidden="true" className="size-9 sm:size-[54px]">
      <g fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
        <path d="M48 23a21.5 21.5 0 1 1-14-15M27 2v9M27 45v9M2 28h9M44 28h9"/>
      </g>
      <path fill="currentColor" d="M15 23 53 3 34 42l-5-14 16-17-18 15zM23 30l4 2-9 7z"/>
    </svg>
    TravelPlan
  </Link>;
}

export function LandingHeader() {
  return <header className="sticky top-0 z-40 flex h-20 items-center justify-between border-b border-border bg-header px-3 sm:px-8 xl:px-16">
    <Logo/>
    <div className="flex items-center gap-3 text-xs font-bold sm:gap-9 sm:text-lg">
      <Link className="text-navy hover:text-primary hover:underline" href="/login">Đăng nhập</Link>
      <Link className="inline-flex h-12 items-center rounded-[10px] bg-primary px-3 text-white hover:bg-primary-hover sm:px-6" href="/register">Đăng ký miễn phí</Link>
    </div>
  </header>;
}
