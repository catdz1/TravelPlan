import type { ReactNode } from "react";

const styles = {
  info: "bg-blue-soft text-blue",
  success: "bg-mint-soft text-mint",
  warning: "bg-amber-soft text-amber",
  error: "bg-danger-soft text-danger",
};

export function Badge({ children, tone = "info", className }: {
  children: ReactNode; tone?: keyof typeof styles; className?: string;
}) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${className ?? styles[tone]}`}>
    {children}
  </span>;
}
