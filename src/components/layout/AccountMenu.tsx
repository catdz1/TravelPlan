"use client";

import Link from "next/link";
import { useState } from "react";
import { Bookmark, Mail, LogOut, UserRound } from "lucide-react";
import { authPost, useAuth } from "../providers/AuthProvider";
import { Badge } from "../ui/Badge";
import { SafeImage } from "../ui/SafeImage";

export function AccountMenu() {
  const { user, logout } = useAuth();
  const [notice, setNotice] = useState("");
  if (!user) return null;
  const name = user.name;
  const initials = name ? name.trim().split(/\s+/).slice(-2).map(part => part[0]).join("").toUpperCase() : <UserRound size={18} />;
  const style = "grid size-9 shrink-0 place-items-center rounded-full bg-blue-soft font-bold text-primary";

  return <>
    <button className={style} popoverTarget="account" aria-label="Menu tài khoản">
      {user.avatarUrl ? <SafeImage src={user.avatarUrl} alt={user.name} className="size-9 rounded-full" fallback={initials} /> : initials}
    </button>
    <div id="account" popover="auto" className="top-16 right-6 left-auto w-72 space-y-3 rounded-xl border border-border bg-card p-5 wrap-anywhere whitespace-normal text-text">
      <div><strong>{user.name}</strong>
        {user.email ? <p className="mt-1 text-muted">{user.email}</p> :
          <Link href="/complete-profile" className="block text-primary underline">Chưa bổ sung email</Link>}
      </div>
      {user.email && !user.emailVerifiedAt && <>
        <Badge tone="warning">Chưa xác minh email</Badge>
        <button className="block font-semibold text-primary" onClick={async () => {
          try { setNotice((await authPost("resend-verification")).message ?? "Đã gửi lại."); }
          catch { setNotice("Chưa thể gửi lại. Vui lòng thử sau."); }
        }}>Gửi lại liên kết xác minh</button>
      </>}
      <Link href="/favorites" onClick={e => e.currentTarget.parentElement?.hidePopover()} className="flex items-center gap-2 font-semibold text-primary"><Bookmark size={16}/>Đã lưu</Link>
      <Link href="/invitations" onClick={e => e.currentTarget.parentElement?.hidePopover()} className="flex items-center gap-2 font-semibold text-primary"><Mail size={16}/>Lời mời</Link>
      {notice && <p role="status">{notice}</p>}
      <button className="flex w-full items-center gap-2 border-t border-border pt-3 font-semibold text-danger"
        onClick={() => logout().then(() => window.location.replace("/")).catch(() => setNotice("Chưa thể đăng xuất."))}>
        <LogOut size={16} />Đăng xuất
      </button>
    </div>
  </>;
}
