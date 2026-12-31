"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useLayoutEffect, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { changeSession, loadSession, observeSession, recoverSession, sessionStamp, type User } from "@/services/session";
import { ApiError } from "@/services/api";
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

const sessionQuery = { queryKey: key, networkMode: "always" as const, queryFn: ({ signal }: { signal: AbortSignal }) => loadSession(signal), retry: false };

// Chỉ kiểm tra khi mở hộp thoại hoặc máy chủ nhận được dấu hiệu phiên.
export function useHomeSession() {
  return useQuery({ ...sessionQuery, staleTime: 0, refetchOnMount: "always" });
}

function useSession() {
  const client = useQueryClient();
  const path = usePathname();
  useLayoutEffect(() => observeSession((session, clear) => {
    if (clear) {
      client.removeQueries({ predicate: q => q.queryKey[0] !== "auth" && q.queryKey[0] !== "public-itinerary" });
    } else {
      void client.invalidateQueries({ predicate: q => q.queryKey[0] === "workspace" &&
        q.state.fetchStatus === "idle" && q.state.error instanceof ApiError && q.state.error.status === 401 });
    }
    client.setQueryData(key, session);
  }), [client]);
  const { data, isPending, isError, refetch } = useQuery({
    ...sessionQuery, enabled: path !== "/" && path !== "/s" && !path.startsWith("/s/"),
    staleTime: 60000, refetchOnWindowFocus: true, refetchInterval: 60000,
  });
  async function update(route: string, body?: object) {
    await client.cancelQueries({ queryKey: key });
    const result = await authPost(route, body);
    if (route === "logout" || route === "login" || route === "register") {
      if (route !== "logout" && !result.user?.id) throw new Error();
      changeSession(result.user ?? null);
    }
    else await client.invalidateQueries({ queryKey: key });
  }
  return {
    user: data?.user ?? null, providers: data?.providers, isPending, sessionError: isError, retrySession: refetch,
    login: (body: object) => update("login", body), register: (body: object) => update("register", body),
    logout: () => update("logout"), refresh: () => recoverSession(sessionStamp()),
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
