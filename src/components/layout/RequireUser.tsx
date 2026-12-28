"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "../providers/AuthProvider";
import { Loading, NavLink } from "./Screen";

export function RequireUser({ children }: { children: ReactNode }) {
  const { isPending, user } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => {
    if (isPending) return;
    const next = encodeURIComponent(path + (query ? "?" + query : ""));
    if (!user) router.replace("/login?next=" + next);
    else if (user.email === null) router.replace("/complete-profile?next=" + next);
  }, [isPending, user, router, path, query]);
  return user && user.email !== null ? children : <Loading />;
}

export function Failure({ message }: { message?: string }) {
  return <div className="space-y-4 p-14 text-center"><p role="alert">{message || "Không thể tải dữ liệu."}</p>
    <NavLink href="/dashboard">Chuyến đi của tôi</NavLink></div>;
}
