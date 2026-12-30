"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

type User = { id: string; name: string; email: string | null; emailVerifiedAt: string | null; avatarUrl: string };
type Session = { user: User | null; providers?: ("GOOGLE" | "FACEBOOK")[] };
const key = ["auth", "me"];

class AuthRequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function authMessage(error: unknown) {
  return error instanceof AuthRequestError ? error.message : "Không thể kết nối. Vui lòng thử lại.";
}

function failure(route: string, status: number) {
  if (status === 429) return "Quá nhiều yêu cầu. Vui lòng thử lại sau.";
  if (status === 401) return route === "login" ? "Email hoặc mật khẩu không đúng." : "Phiên đăng nhập đã hết hạn.";
  if (status === 409) return route === "resend-verification" ? "Email đã được xác minh." : "Email đã được đăng ký.";
  if (status === 400 && (route === "reset-password" || route === "verify-email")) return "Liên kết không hợp lệ hoặc đã hết hạn.";
  if (status === 400 || status === 413) return "Dữ liệu không hợp lệ. Vui lòng kiểm tra lại.";
  return "Không thể xử lý yêu cầu lúc này. Vui lòng thử lại sau.";
}

export async function authPost(route: string, body: object = {}) {
  const response = await fetch("/api/auth/" + route, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store",
  });
  if (!response.ok) throw new AuthRequestError(response.status, failure(route, response.status));
  const data = await response.json();
  return data as { message?: string; user?: User };
}

async function readSession(signal?: AbortSignal) {
  const response = await fetch("/api/auth/me", { cache: "no-store", signal });
  if (!response.ok) throw new Error("Không đọc được phiên.");
  return { session: await response.json() as Session, renew: response.headers.has("X-Session-Renew") };
}

async function loadSession(signal: AbortSignal) {
  const current = await readSession(signal);
  if (!current.renew) return current.session;
  // Tab khác có thể vừa xoay token trong khi tab này đợi khóa.
  async function renew() {
    const latest = await readSession(signal);
    if (!latest.renew) return latest.session;
    try { await authPost("refresh"); }
    catch (error) {
      if (!(error instanceof AuthRequestError && error.status === 401)) throw error;
      // Máy chủ đã xóa phiên hết hạn, danh sách nhà cung cấp vẫn dùng được.
    }
    return (await readSession(signal)).session;
  }
  return navigator.locks ? navigator.locks.request("travelplan-session", renew) : renew();
}

const sessionQuery = { queryKey: key, queryFn: ({ signal }: { signal: AbortSignal }) => loadSession(signal), retry: false };

// Chỉ kiểm tra khi mở hộp thoại hoặc máy chủ nhận được dấu hiệu phiên.
export function useHomeSession() {
  return useQuery({ ...sessionQuery, staleTime: 0, refetchOnMount: "always" });
}

function useSession() {
  const client = useQueryClient();
  const path = usePathname();
  const { data, isPending, isError, refetch } = useQuery({
    ...sessionQuery, enabled: path !== "/" && path !== "/s" && !path.startsWith("/s/"),
    staleTime: 60000, refetchOnWindowFocus: true, refetchInterval: 60000,
  });
  async function update(route: string, body?: object) {
    await client.cancelQueries({ queryKey: key });
    const result = await authPost(route, body);
    if (route === "logout" || route === "login" || route === "register") {
      if (route !== "logout" && !result.user?.id) throw new Error();
      client.setQueryData<Session>(key, { user: result.user ?? null, providers: data?.providers });
      for (const scope of ["workspace", "trips", "favorites", "catalog", "invitations"]) client.removeQueries({ queryKey: [scope] });
    }
    else await client.invalidateQueries({ queryKey: key });
  }
  return {
    user: data?.user ?? null, providers: data?.providers, isPending, sessionError: isError, retrySession: refetch,
    login: (body: object) => update("login", body), register: (body: object) => update("register", body),
    logout: () => update("logout"), refresh: () => update("refresh"),
    reload: () => client.invalidateQueries({ queryKey: key }),
  };
}

const Context = createContext<ReturnType<typeof useSession> | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  return <Context.Provider value={session}>{children}</Context.Provider>;
}

export function useAuth() {
  const session = useContext(Context);
  if (!session) throw new Error("Thiếu AuthProvider.");
  return session;
}
