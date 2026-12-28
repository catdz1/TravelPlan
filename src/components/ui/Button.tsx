import type { ComponentProps } from "react";

export function Button({ className = "", ...props }: ComponentProps<"button">) {
  return <button type="button" className={`inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 font-semibold text-card hover:bg-primary-hover disabled:opacity-50 ${className}`} {...props} />;
}
