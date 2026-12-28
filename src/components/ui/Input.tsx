import type { ComponentProps } from "react";

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input  className={`min-w-0 rounded-lg border border-border bg-card px-3 py-2 placeholder:text-muted ${className}`} {...props} />;
}
