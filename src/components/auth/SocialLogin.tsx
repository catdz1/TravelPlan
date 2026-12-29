"use client";

import { useAuth } from "@/components/providers/AuthProvider";

function ProviderIcon({ google }: { google: boolean }) {
  return google ? <svg width="19" height="19" aria-hidden="true" viewBox="0 0 24 24">
    <path fill="#4285f4" d="M23.5 12.3q0-1.1-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6l3.9 3a11.7 11.7 0 0 0 3.5-8.8"/>
    <path fill="#34a853" d="M12 24c3.2 0 6-1 8-2.9l-3.9-3A7.2 7.2 0 0 1 5.2 14L1 17.4A12 12 0 0 0 12 24"/>
    <path fill="#fbbc05" d="M5.2 14a7 7 0 0 1 0-4L1 6.6a12 12 0 0 0 0 10.8z"/>
    <path fill="#ea4335" d="M12 4.7a6.6 6.6 0 0 1 4.7 1.8l3.5-3.3A12 12 0 0 0 1 6.6L5.2 10A7.2 7.2 0 0 1 12 4.7"/>
  </svg> : <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24">
    <circle fill="#1877f2" cx="12" cy="12" r="12"/>
    <path fill="white" d="M14 24v-9h3l.5-3H14v-2c0-1.5.5-2 2-2h2V5l-3-.2Q10 4.8 10 10v2H7v3h3v9z"/>
  </svg>;
}

export function SocialLogin({ next, modal, busy, start }: {
  next: string; modal: boolean; busy: boolean; start: () => boolean;
}) {
  const { providers, sessionError, retrySession, isPending } = useAuth();
  const query = new URLSearchParams({ next });
  if (modal) query.set("source", "modal");
  const style = "flex h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-border text-sm font-bold";
  return <div className="mt-4">
    <div className="mb-3 flex items-center gap-3 text-xs text-ink">
      <hr className="flex-1 border-border"/>Hoặc tiếp tục với<hr className="flex-1 border-border"/>
    </div>
    {isPending ? <p role="status" className="text-center">Đang tải phương thức đăng nhập…</p>
      : sessionError || !providers ? <p role="alert" className="text-center text-sm">
        Chưa tải được phương thức đăng nhập.{" "}
        <button type="button" disabled={busy} className="font-bold text-primary hover:underline" onClick={() => void retrySession()}>Thử lại</button>
      </p> : <div className="space-y-2.5">
        {(["GOOGLE", "FACEBOOK"] as const).map(provider => {
          const google = provider === "GOOGLE";
          const name = google ? "Google" : "Facebook";
          const label = <><ProviderIcon google={google}/>Tiếp tục với {name}</>;
          if (!providers.includes(provider)) return <div key={provider}>
            <button disabled type="button" aria-describedby={"hint-" + provider} className={style + " bg-canvas text-ink"}>
              {label}
              {!google && <span className="rounded-full bg-primary-soft px-2 py-1 text-[11px] text-primary">Sắp ra mắt</span>}
            </button>
            <p id={"hint-" + provider} tabIndex={0} className="mt-1 text-center text-xs text-ink">
              {google ? "Google chưa khả dụng. Hãy dùng email." : providers.includes("GOOGLE") ? "Bạn có thể dùng email hoặc Google để tiếp tục." : "Bạn có thể dùng email để tiếp tục."}
            </p>
          </div>;
          return <a key={provider} href={"/api/auth/" + provider.toLowerCase() + "?" + query}
            className={style + " hover:bg-primary-soft aria-disabled:opacity-60"} aria-disabled={busy}
            onClick={e => {
              if (busy) e.preventDefault();
              else if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && !start()) e.preventDefault();
            }}>{label}</a>;
        })}
      </div>}
  </div>;
}
