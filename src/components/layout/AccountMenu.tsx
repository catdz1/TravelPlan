"use client";

import Link from "next/link";
import { useState } from "react";
import { Bookmark, Mail, LogOut } from "lucide-react";
import { useAuth } from "../providers/AuthProvider";
import { Badge } from "../ui/Badge";
import { UserAvatar } from "../ui/UserAvatar";
import { ResendVerification } from "@/features/workspace/VerificationNotice";

export function AccountMenu() {
  const { user, logout } = useAuth();
  const [notice, setNotice] = useState("");
  if (!user) return null;
  const unverified = user.email && !user.emailVerifiedAt;

  return <>
    <button className="relative shrink-0 rounded-full" popoverTarget="account" aria-label="Menu tài khoản"
      title={unverified ? "Chưa xác minh email" : user.name}>
      <UserAvatar src={user.avatarUrl} name={user.name}/>
      {unverified && <span className="absolute top-0 right-0 size-2.5 rounded-full bg-apricot ring-2 ring-header"/>}
    </button>
    <div id="account" popover="auto" className="top-16 right-[max(16px,calc(50%-676px))] left-auto w-72 space-y-3 rounded-xl border border-border bg-card p-5 wrap-anywhere whitespace-normal text-text">
      <div><strong>{user.name}</strong>
        {user.email ? <p className="mt-1 text-muted">{user.email}</p> :
          <Link href="/complete-profile" className="block text-primary underline">Chưa bổ sung email</Link>}
      </div>
      {unverified && <>
        <Badge tone="warning">Chưa xác minh email</Badge>
        <div className="text-primary"><ResendVerification/></div>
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
