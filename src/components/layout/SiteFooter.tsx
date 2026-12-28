"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { slug } from "@/lib/validation/trip";

export function SiteFooter() {
  const path = usePathname();
  const query = useSearchParams();
  if (path !== "/" && path !== "/explore" && !path.startsWith("/templates/") &&
    !(path.startsWith("/places/") && !query.has("mode") && !query.has("tripId"))) return null;
  return <footer className="border-t border-border bg-card">
    <div className="mx-auto flex max-w-7xl gap-7 p-7 font-semibold text-muted">
      <Link className="mr-auto text-primary" href="/">TravelPlan</Link>
      <Link href="/explore">Khám phá</Link><Link href={"/templates/" + slug}>Lịch trình mẫu</Link>
      <Link href="/demo/itinerary">Dùng thử</Link>
    </div>
  </footer>;
}
