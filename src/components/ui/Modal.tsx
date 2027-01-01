"use client";

import { useOffline } from "@/hooks/useOffline";
import { X } from "lucide-react";
import { createContext, useContext, useLayoutEffect, useId, useRef, useState, type ReactNode } from "react";

// Khóa ngay trong sự kiện gửi, trước khi observer của mutation báo isPending.
export function useModalSubmission() {
  const [busy, setBusy] = useState(false);
  function start(done?: () => void) {
    setBusy(true);
    return { onSettled: () => {
      setBusy(false);
      done?.();
    } };
  }
  return { busy, start };
}

const CloseContext = createContext<{ busy: boolean; dismiss: () => void } | null>(null);

export function ModalCancel() {
  const { busy, dismiss } = useContext(CloseContext)!;
  return <button type="button" disabled={busy} onClick={dismiss}>Hủy</button>;
}

export function Modal({ open, busy = false, title, children, onClose }: {
  open: boolean; busy?: boolean; title: string; children: ReactNode; onClose: () => void;
}) {
  const offline = useOffline();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    if (!open) return;
    const trigger = document.activeElement;
    dialog.showModal();
    const first = dialog.querySelector<HTMLElement>("form input:enabled:not([type=hidden]), form select:enabled, form textarea:enabled");
    first?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);
  function dismiss() {
    if (!busy) onClose();
  }
  return <dialog ref={ref} aria-labelledby={id} aria-describedby={id + "-state"} onKeyDown={event => {
    if (event.key !== "Tab" || event.defaultPrevented) return;
    const stops = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      "a[href],button:enabled,input:enabled,select:enabled,textarea:enabled,[tabindex]"
    )).filter(el => el.tabIndex >= 0 && el.getClientRects().length && !el.closest("[inert]"));
    const index = stops.findIndex(el => el === document.activeElement);
    if (index < 0 || (event.shiftKey ? index === 0 : index === stops.length - 1)) {
      event.preventDefault();
      stops.at(event.shiftKey ? -1 : 0)?.focus();
    }
  }} onCancel={event => {
    event.preventDefault();
    dismiss();
  }}
    className="m-auto w-xl max-w-[90vw] rounded-2xl border border-border bg-card p-6 text-text transition duration-150 backdrop:bg-text/30 starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none">
    <div className="mb-4 flex items-center justify-between">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      <button type="button" disabled={busy} onClick={dismiss} aria-label="Đóng"><X size={20} /></button>
    </div>
    <p id={id + "-state"} role="status" className={busy ? "mb-2 text-sm text-primary" : "sr-only"}>
      {busy ? "Đang lưu…" : "Nhấn Escape để đóng."}
    </p>
    {offline && <p role="alert" className="mb-2 text-sm text-amber">Ngoại tuyến. Hãy kết nối lại trước khi gửi thay đổi.</p>}
    <CloseContext value={{ busy, dismiss }}>{children}</CloseContext>
  </dialog>;
}
