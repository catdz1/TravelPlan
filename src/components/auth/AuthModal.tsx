"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { useHomeSession } from "@/components/providers/AuthProvider";
import { authNext } from "@/lib/page-access";
import { AuthForm } from "./AuthForm";
import { changeAuthMode, type ModalMode } from "./AuthLink";
import { VietnamMap } from "./VietnamMap";
import { screens } from "./screens";
import "./auth-modal.css";

function trapTab(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return;
  const items = event.currentTarget.querySelectorAll<HTMLElement>("input, button:enabled, a[href], [tabindex='0']");
  const first = items[0], last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function Dialog({ mode, next }: { mode: ModalMode; next: string }) {
  const session = useHomeSession();
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const screen = mode === "forgot" ? "forgot-password" : mode;
  const [title, description] = screens[screen];

  useEffect(() => {
    if (!busy && session.isSuccess && !session.isFetching && session.data.user) {
      window.location.replace(session.data.user.email === null ? "/complete-profile?next=" + encodeURIComponent(next) : next);
    }
  }, [session.isFetching, session.isSuccess, session.data, next, busy]);

  useLayoutEffect(() => {
    const node = dialog.current!;
    const opener = document.activeElement;
    const { scrollX, scrollY } = window;
    node.showModal();
    return () => {
      node.close();
      const target = opener instanceof HTMLElement && opener !== document.body && opener.isConnected
        ? opener : document.querySelector<HTMLElement>('header a[href="/login"]');
      // Back có thể đưa tiêu điểm và trang về phần tử mang hash sau khi dialog đóng.
      requestAnimationFrame(() => {
        if (window.location.pathname !== "/" || document.querySelector("dialog:modal")) return;
        window.scrollTo({ left: scrollX, top: scrollY, behavior: "instant" });
        target?.focus({ preventScroll: true });
      });
    };
  }, []);

  useLayoutEffect(() => {
    panel.current!.scrollTop = 0;
    panel.current!.querySelector("input")?.focus({ preventScroll: true });
  }, [mode]);

  function close() {
    if (!busy) changeAuthMode(null);
  }

  return <dialog ref={dialog} className="auth-modal" aria-modal="true" aria-labelledby="auth-title" aria-describedby="auth-description"
    onKeyDown={trapTab} onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="auth-columns">
      <VietnamMap/>
      <button type="button" onClick={close} aria-label="Đóng" disabled={busy}
        className="absolute top-[15px] right-[15px] z-10 grid size-[33px] place-items-center rounded-full bg-surface-low text-ink hover:bg-blue-soft disabled:opacity-60">
        <X size={19}/>
      </button>
      <div ref={panel} className="auth-panel" data-mode={mode}>
        <div className="my-auto w-full">
          <h2 id="auth-title" className="pr-6 text-[29px] leading-tight font-extrabold tracking-tight">{title}</h2>
          <p id="auth-description" className="mt-1.5 text-sm leading-relaxed text-[#566077]">{description}</p>
          <AuthForm key={mode} mode={screen} next={next} token={null} modal={{ email, setEmail, setBusy }}/>
        </div>
      </div>
    </div>
  </dialog>;
}

function RestoreSession() {
  const session = useHomeSession();
  useEffect(() => {
    if (session.isFetchedAfterMount && session.isSuccess && !session.isFetching && session.data.user) {
      window.location.replace("/workspace");
    }
  }, [session.isFetchedAfterMount, session.isSuccess, session.isFetching, session.data]);
  return null;
}

export function AuthModal({ restoreSession }: { restoreSession: boolean }) {
  const params = useSearchParams();
  const mode = params.get("auth");
  if (mode !== "login" && mode !== "register" && mode !== "forgot") return restoreSession ? <RestoreSession/> : null;
  return <Dialog mode={mode} next={authNext(params.get("next"))}/>;
}
