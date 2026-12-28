import type { ReactNode } from "react";
import { RequireUser } from "@/components/layout/RequireUser";

export default function Layout({ children }: { children: ReactNode }) {
  return <RequireUser>{children}</RequireUser>;
}
