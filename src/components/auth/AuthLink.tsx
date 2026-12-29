"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export type ModalMode = "login" | "register" | "forgot";

export function changeAuthMode(mode: ModalMode | null) {
  const url = new URL(window.location.href);
  const openedHere = history.state?.travelPlanAuth === true;
  if (!mode && openedHere) {
    history.back();
    return;
  }
  if (url.searchParams.has("auth") && url.searchParams.has("provider") && url.searchParams.has("error")) {
    url.searchParams.delete("provider");
    url.searchParams.delete("error");
  }
  if (mode) url.searchParams.set("auth", mode);
  else {
    url.searchParams.delete("auth");
    url.searchParams.delete("next");
  }
  history.replaceState({ travelPlanAuth: openedHere }, "", url);
}

export function AuthLink({ href, className, children }: {
  href: "/login" | "/register"; className?: string; children: ReactNode;
}) {
  return <Link href={href} className={className} aria-haspopup="dialog" prefetch={false} onNavigate={event => {
    event.preventDefault();
    const url = new URL(window.location.href);
    url.searchParams.set("auth", href.slice(1));
    history.pushState({ travelPlanAuth: true }, "", url);
  }}>{children}</Link>;
}
