"use client";

import { useParams } from "next/navigation";
import { Workspace } from "@/components/layout/Workspace";
import type { ReactNode } from "react";

export default function Trip({ children }: { children: ReactNode }) {
  const { tripId } = useParams<{ tripId: string }>();
  return <Workspace id={tripId}>{children}</Workspace>;
}
