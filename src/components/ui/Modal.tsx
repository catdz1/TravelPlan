"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

export function Modal({ open, title, children, onClose }: {
  open: boolean; title: string; children: ReactNode; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    if (open) dialog.showModal();
    else dialog.close();
    return () => dialog.close();
  }, [open]);
  return <dialog ref={ref} aria-labelledby={id} onCancel={onClose}
    className="m-auto w-xl max-w-[90vw] rounded-2xl border border-border bg-card p-6 text-text transition duration-150 backdrop:bg-text/30 starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none">
    <div className="mb-4 flex items-center justify-between">
      <h2 id={id} className="text-lg font-semibold">{title}</h2>
      <button type="button" onClick={onClose} aria-label="Đóng"><X size={20} /></button>
    </div>
    {children}
  </dialog>;
}
