"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useUiStore } from "@/store/useUiStore";
import { usePathname, useSearchParams } from "next/navigation";

import Link from "next/link";
import { terminalError } from "@/lib/trip-queries";
import { AuthProvider } from "./AuthProvider";

function ToastContainer() {
  const path = usePathname();
  const params = useSearchParams();
  const tripId = path.match(/^\/trips\/([^/]+)\//)?.[1] ?? params.get("tripId");
  const itinerary = tripId ? "/trips/" + encodeURIComponent(tripId) + "/itinerary" : "/workspace";
  const toast = useUiStore(s => s.toasts[0]);
  const dismiss = useUiStore(s => s.dismiss);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => dismiss(toast.id), 3500);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);
  return <div role="status" className="fixed right-6 bottom-6 z-50 print:hidden">
    {toast && <div className={`rounded-lg px-4 py-3 ${toast.tone === "error" ? "bg-danger-soft text-danger" : "bg-mint-soft text-mint"}`}>
      <button onClick={() => dismiss(toast.id)}>{toast.message}</button>
      {toast.tone === "itinerary" && <Link href={itinerary} className="ml-3 font-bold underline" onClick={() => dismiss(toast.id)}>Mở lịch trình</Link>}
    </div>}
  </div>;
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: {
      retry: (count, error) => !terminalError(error) && count < 3,
      staleTime: Infinity, refetchOnWindowFocus: false,
    } },
  }));
  return <QueryClientProvider client={client}>
    <Suspense fallback={<p className="p-10 text-center">Đang tải…</p>}><AuthProvider>{children}</AuthProvider></Suspense>
    <Suspense><ToastContainer /></Suspense>
  </QueryClientProvider>;
}
