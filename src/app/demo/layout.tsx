import { Workspace } from "@/components/layout/Workspace";
import type { ReactNode } from "react";

export default function Demo({ children }: { children: ReactNode }) {
  return <Workspace>{children}</Workspace>;
}
