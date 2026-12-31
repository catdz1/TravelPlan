import { ModalCancel } from "./Modal";
import type { ReactNode } from "react";
import { Button } from "./Button";

export function FormField({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <label className="flex min-w-0 flex-col gap-1.5">
    <span className="text-xs font-semibold">{label}</span>
    {children}
    {error && <span role="alert" className="text-xs text-danger">{error}</span>}
  </label>;
}

export function FormActions({ pending }: { pending: boolean }) {
  return <div className="flex justify-end gap-4 pt-2">
    <ModalCancel />
    <Button type="submit" disabled={pending}>Lưu thay đổi</Button>
  </div>;
}
