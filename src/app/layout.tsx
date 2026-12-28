import { Suspense, type ReactNode } from "react";
import { Plus_Jakarta_Sans } from "next/font/google";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { TopNavBar } from "@/components/layout/TopNavBar";
import { SiteFooter } from "@/components/layout/SiteFooter";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plus-jakarta-sans",
});

export const metadata = { title: "TravelPlan · Kế hoạch chuyến đi", description: "Cùng lên lịch trình và quản lý chi tiêu cho chuyến đi." };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="vi" className={jakarta.variable}>
    <body>
      <QueryProvider>
        <Suspense fallback={<div className="h-16 bg-header" />}><TopNavBar /></Suspense>
        <main className="min-h-[calc(100vh-64px)] bg-canvas"><Suspense fallback={<p className="p-10 text-center">Đang tải…</p>}>{children}</Suspense></main>
        <Suspense><SiteFooter /></Suspense>
      </QueryProvider>
    </body>
  </html>;
}
