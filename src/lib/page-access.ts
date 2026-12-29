import { sanitizeNextPath } from "./validation/auth";

export const tabs = {
  itinerary: "Lịch trình", explore: "Khám phá", overview: "Tổng quan",
  budget: "Ngân sách", share: "Chia sẻ",
};
export type WorkspaceTab = keyof typeof tabs;

export function workspacePath(id?: string, tab: WorkspaceTab = "itinerary") {
  return (id ? "/trips/" + encodeURIComponent(id) : "/workspace") + "/" + tab;
}

export function authNext(raw?: string | null) {
  const next = sanitizeNextPath(raw);
  const path = new URL(next, "https://travelplan.invalid").pathname.replace(/\/+$/, "");
  return ["", "/dashboard", "/login", "/register"].includes(path) ? "/workspace" : next;
}

export function pageRedirect(pathname: string, search: string, authenticated: boolean) {
  const params = new URLSearchParams(search);
  params.delete("_rsc");
  if (pathname === "/login" || pathname === "/register") {
    return authenticated ? authNext(params.get("next")) : null;
  }
  if (pathname === "/") return authenticated ? "/workspace" : null;
  if (authenticated) return null;
  const next = sanitizeNextPath(pathname + (params.size ? "?" + params : ""));
  return "/login?next=" + encodeURIComponent(next);
}
