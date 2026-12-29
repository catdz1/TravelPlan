import { sanitizeNextPath } from "./validation/auth";

export function pageRedirect(pathname: string, search: string, authenticated: boolean) {
  if (["/", "/login", "/register"].includes(pathname)) {
    return authenticated ? "/dashboard" : null;
  }
  if (authenticated) return null;
  const params = new URLSearchParams(search);
  params.delete("_rsc");
  const next = sanitizeNextPath(pathname + (params.size ? "?" + params : ""));
  return "/login?next=" + encodeURIComponent(next);
}
