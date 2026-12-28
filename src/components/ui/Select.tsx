import { ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <span className="relative inline-flex items-center">
    <select className={`w-full appearance-none rounded-lg border border-border bg-card py-2 pr-9 pl-3 ${className}`} {...props} />
    <ChevronDown size={16} aria-hidden className="pointer-events-none absolute right-3" />
  </span>;
}
