"use client";

import { X } from "lucide-react";
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";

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
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (open) dialog.showModal();
    else dialog.close();
    return () => dialog.close();
  }, [open]);
  function dismiss() {
    if (!busy) onClose();
  }
  return <dialog ref={ref} aria-labelledby={id} onCancel={event => {
    event.preventDefault();
    dismiss();
  }}
    className="m-auto w-xl max-w-[90vw] rounded-2xl border border-border bg-card p-6 text-text transition duration-150 backdrop:bg-text/30 starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none">
    <div className="mb-4 flex items-center justify-between">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      <button type="button" disabled={busy} onClick={dismiss} aria-label="Đóng"><X size={20} /></button>
    </div>
    <CloseContext value={{ busy, dismiss }}>{children}</CloseContext>
  </dialog>;
}
