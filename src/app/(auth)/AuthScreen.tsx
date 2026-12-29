"use client";

import { authNext } from "@/lib/page-access";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Compass, MapPin } from "lucide-react";
import { authMessage, authPost, useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SafeImage } from "@/components/ui/SafeImage";
import { verifySchema } from "@/lib/validation/auth";
import { AuthForm } from "@/components/auth/AuthForm";
import { screens, invalidLink, oauthErrors, type Mode } from "@/components/auth/screens";

const secondary = "flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 font-semibold hover:bg-primary-soft";

function Brand() {
  return <Link href="/" className="inline-flex items-center gap-2 text-xl font-bold"><Compass size={20} />TravelPlan</Link>;
}

function Verification({ token }: { token: string | null }) {
  const { user, reload } = useAuth();
  const [status, setStatus] = useState("Đang xác minh email…");
  const [done, setDone] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const task = verifySchema.safeParse({ token }).success
      ? authPost("verify-email", { token }) : Promise.reject(new Error(invalidLink));
    task.then(() => {
      setStatus("Email đã được xác minh thành công."); setDone(true); void reload();
    }).catch(error => setStatus(error instanceof Error && error.message === invalidLink ? invalidLink : authMessage(error)));
  }, [token, reload]);
  return <div className="mt-5 space-y-5">
    <p role="status">{status}</p>
    {!done && user?.email && !user.emailVerifiedAt && <Button onClick={async () => {
      try { setStatus((await authPost("resend-verification")).message ?? "Đã gửi lại."); }
      catch { setStatus("Chưa thể gửi lại liên kết. Vui lòng thử sau."); }
    }}>Gửi lại liên kết xác minh</Button>}
    <Link className={secondary} href={user ? "/workspace" : "/login"}>{user ? "Mở lịch trình" : "Đăng nhập"}</Link>
  </div>;
}

export function AuthScreen({ mode }: { mode: Mode }) {
  const params = useSearchParams();
  const next = authNext(params.get("next"));
  const token = params.get("token");
  const split = mode === "login" || mode === "register";
  const error = params.get("error");
  const [title, description] = screens[mode];
  return <div className={split ? "grid min-h-dvh lg:grid-cols-2" : "grid min-h-dvh place-items-center"}>
    {split && <aside className="relative hidden overflow-hidden lg:block">
      <SafeImage src="/images/trips/heritage.jpg" alt="Khung cảnh di sản Việt Nam" className="absolute! inset-0" />
      <div className="absolute inset-0 flex flex-col items-start justify-between bg-linear-to-t from-text/90 via-text/25 to-text/55 p-14 text-card">
        <Brand />
        <div className="max-w-md pb-10">
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold"><MapPin size={18} />Hội An, Việt Nam</p>
          <p className="text-4xl leading-tight font-bold tracking-tight min-[1280px]:text-5xl">Cùng lên lịch.<br />Cùng khám phá.</p>
        </div>
      </div>
    </aside>}
    <div className="grid w-full place-items-center px-5 py-4">
      <Card className="w-full max-w-[456px] px-7 py-6 sm:px-9">
        <div className={"mb-6 text-primary " + (split ? "lg:hidden" : "")}><Brand /></div>
        <h1 className="text-[26px] font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-2 leading-relaxed text-muted">{description}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-danger-soft p-3 text-danger">{oauthErrors.get(error) ?? "Không thể đăng nhập. Vui lòng thử lại."}</p>}
        {mode === "verify-email" ? <Verification key={token} token={token} /> : <AuthForm key={token} mode={mode} next={next} token={token} />}
      </Card>
    </div>
  </div>;
}
