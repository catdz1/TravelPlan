"use client";

import { useOffline } from "@/hooks/useOffline";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useAuth } from "../providers/AuthProvider";
import { Loading, NavLink } from "./Screen";

export function RetryNotice({ retry, message = "Chưa thể tải dữ liệu. Vui lòng kiểm tra kết nối." }: {
  retry: () => void; message?: string;
}) {
  return <div role="alert" className="mx-auto flex max-w-lg flex-wrap items-center justify-center gap-2 rounded-lg bg-amber-soft p-3 text-sm text-amber">
    {message}
    <button type="button" className="font-semibold underline" onClick={retry}>Thử lại</button>
  </div>;
}

// Workspace cũng được dùng bên ngoài layout /trips. Chỉ gắn một guard cho mỗi cây.
const Guarded = createContext(false);

export function RequireUser({ children }: { children: ReactNode }) {
  const guarded = useContext(Guarded);
  return guarded ? children : <SessionGuard>{children}</SessionGuard>;
}

function SessionGuard({ children }: { children: ReactNode }) {
  const { isPending, user, sessionError, retrySession } = useAuth();
  const offline = useOffline();
  const router = useRouter();
  const path = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => {
    if (isPending || sessionError) return;
    const next = encodeURIComponent(path + (query ? "?" + query : ""));
    if (!user) router.replace("/login?next=" + next);
    else if (user.email === null) router.replace("/complete-profile?next=" + next);
  }, [isPending, sessionError, user, router, path, query]);
  const warning = sessionError && <RetryNotice message="Chưa thể kiểm tra phiên đăng nhập." retry={() => void retrySession()} />;
  if (!user || user.email === null) return warning || <Loading />;
  return <>
    {offline && !warning && <p role="alert" className="fixed inset-x-3 bottom-4 z-50 mx-auto w-fit max-w-full rounded-lg bg-amber-soft p-3 text-amber">Đang ngoại tuyến. Thay đổi chưa gửi có thể chưa được lưu. Hãy kết nối lại.</p>}
    {warning && <div className="fixed inset-x-3 bottom-4 z-50">{warning}</div>}
    <Guarded.Provider value>{children}</Guarded.Provider>
  </>;
}

export function Failure({ message }: { message?: string }) {
  return <div className="space-y-4 p-14 text-center"><p role="alert">{message || "Không thể tải dữ liệu."}</p>
    <NavLink href="/workspace">Mở lịch trình</NavLink></div>;
}
