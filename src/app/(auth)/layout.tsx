import { Suspense, type ReactNode } from "react";

export const metadata = { referrer: "no-referrer", robots: { index: false } };

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="grid min-h-screen place-items-center">Đang tải…</div>}>
    {children}
  </Suspense>;
}
