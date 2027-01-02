"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { changeSession, connectSessionChannel, currentSession, observeSession, recoverSession, serverSession,
  sessionStamp, withSessionLock, type User } from "@/services/session";
import { api, ApiError } from "@/services/api";
import { bindSessionCache, sessionQuery } from "@/services/session-query";
import { accountMismatchCode, accountMismatchMessage } from "@/lib/session-identity";
import { useUiStore } from "@/store/useUiStore";
const key = sessionQuery.queryKey;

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
  const identify = route === "login" || route === "register";
  const clear = route === "logout" || route === "reset-password";
  async function send() {
    try {
      const data = await api<{ message?: string; user?: User }>("auth/" + route, "POST", body);
      if (identify && !data.user?.id) throw new Error();
      if (identify || clear) changeSession(identify ? data.user! : null);
      return data;
    } catch (error) {
      if (error instanceof ApiError) throw new AuthRequestError(error.status,
        error.code === accountMismatchCode ? error.message : failure(route, error.status));
      throw error;
    }
  }
  return identify || clear ? withSessionLock(send) : send();
}

// Chỉ kiểm tra khi mở hộp thoại hoặc máy chủ nhận được dấu hiệu phiên.
export function useHomeSession() {
  return useQuery({ ...sessionQuery, staleTime: 0, refetchOnMount: "always" });
}

function useSession() {
  const client = useQueryClient();
  const path = usePathname();
  useLayoutEffect(() => {
    const unbind = bindSessionCache(client);
    const disconnect = connectSessionChannel();
    const unnotice = observeSession(value => {
      if (value.syncing) useUiStore.getState().toast(accountMismatchMessage, "error");
    });
    return () => { unnotice(); unbind(); disconnect?.(); };
  }, [client]);
  const data = useSyncExternalStore(observeSession, currentSession, serverSession);
  const { isPending, isError, refetch } = useQuery({
    ...sessionQuery, enabled: path !== "/" && path !== "/s" && !path.startsWith("/s/"),
    staleTime: 60000, refetchOnWindowFocus: true, refetchInterval: 60000,
  });
  async function update(route: string, body?: object) {
    await client.cancelQueries({ queryKey: key });
    await authPost(route, body);
  }
  return {
    user: data.user, providers: data.providers, isPending: isPending || !!data.syncing, sessionError: isError, retrySession: refetch,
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
