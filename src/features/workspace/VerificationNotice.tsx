"use client";

import { useMutation } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { authMessage, authPost, useAuth } from "@/components/providers/AuthProvider";

export function ResendVerification() {
  const resend = useMutation({ mutationFn: () => authPost("resend-verification") });
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <button type="button" disabled={resend.isPending} onClick={() => resend.mutate()}
      className="font-bold underline underline-offset-4 disabled:cursor-wait disabled:opacity-70">
      {resend.isPending ? "Đang gửi…" : "Gửi lại liên kết"}
    </button>
    {resend.isSuccess && <span role="status">{resend.data.message || "Đã gửi lại liên kết. Vui lòng kiểm tra hộp thư."}</span>}
    {resend.error && <span role="alert" className="text-danger">{authMessage(resend.error)}</span>}
  </div>;
}

export function VerificationNotice() {
  const { user } = useAuth();
  if (!user?.email || user.emailVerifiedAt) return null;
  return <aside aria-label="Xác minh email"
    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-amber-soft bg-amber-soft/40 px-4 py-3 text-amber print:hidden">
    <p className="flex items-center gap-2.5 font-medium"><Mail size={18} className="shrink-0"/>
      Xác minh email để bắt đầu tạo chuyến đi.
    </p>
    <ResendVerification/>
  </aside>;
}
