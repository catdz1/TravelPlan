"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, MailCheck, UserRound } from "lucide-react";
import { authMessage, authPost, useAuth } from "@/components/providers/AuthProvider";
import { verifySchema } from "@/lib/validation/auth";
import { changeAuthMode, type ModalMode } from "./AuthLink";
import { invalidLink, oauthErrors, screens, type Mode } from "./screens";
import { SocialLogin } from "./SocialLogin";
import "./auth-modal.css";

type Fields = { name: string; email: string; password: string; confirmPassword: string };
type Modal = { email: string; setEmail: (email: string) => void; setBusy: (busy: boolean) => void };
const link = "font-bold text-primary hover:underline";

export function AuthForm({ mode, next, token, modal }: {
  mode: Mode; next: string; token: string | null; modal?: Modal;
}) {
  const auth = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const oauthError = (mode === "login" || mode === "register") && params.get("error");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const successTitle = useRef<HTMLHeadingElement>(null);
  const [shown, setShown] = useState<Partial<Record<keyof Fields, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const locked = useRef(false);
  const { register, handleSubmit, setError: fieldError, setFocus, getValues, clearErrors, formState: { errors } } =
    useForm<Fields>({ defaultValues: { email: modal?.email ?? "" } });
  const login = mode === "login";
  const signup = mode === "register";
  const reset = mode === "reset-password";
  const complete = mode === "complete-profile";
  const setModalBusy = modal?.setBusy;

  useEffect(() => {
    if (sent) successTitle.current?.focus();
  }, [sent]);

  function clearAttempt() {
    setError("");
    clearErrors();
    if (!oauthError) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("error");
    url.searchParams.delete("provider");
    history.replaceState({ travelPlanAuth: history.state?.travelPlanAuth === true }, "", url);
  }

  useEffect(() => {
    if (!redirecting) return;
    function resume() {
      locked.current = false;
      setBusy(false);
      setRedirecting(false);
      setModalBusy?.(false);
    }
    // Quay về từ OAuth qua bộ nhớ đệm của trình duyệt hoặc hủy điều hướng.
    const navigation = "navigation" in window && window.navigation instanceof EventTarget ? window.navigation : null;
    window.addEventListener("pageshow", resume);
    navigation?.addEventListener("navigateerror", resume);
    return () => {
      window.removeEventListener("pageshow", resume);
      navigation?.removeEventListener("navigateerror", resume);
    };
  }, [redirecting, setModalBusy]);

  function lock(oauth = false) {
    if (locked.current) return false;
    if (oauth) {
      clearAttempt();
      setRedirecting(true);
    }
    locked.current = true;
    setBusy(true);
    setModalBusy?.(true);
    return true;
  }

  function switchLink(target: ModalMode, label: string) {
    return modal ? <button type="button" className={link} disabled={busy} onClick={() => {
      modal.setEmail(getValues("email"));
      changeAuthMode(target);
    }}>{label}</button> : <Link className={link} href={"/" + (target === "forgot" ? "forgot-password" : target) + "?next=" + encodeURIComponent(next)}>{label}</Link>;
  }

  if (reset && !verifySchema.safeParse({ token }).success) return <div className="mt-6 space-y-5">
    <p role="alert" className="text-danger">{invalidLink}</p>
    <Link className={link} href="/forgot-password">Yêu cầu liên kết mới</Link>
  </div>;
  if (sent) return <div className="mt-5 space-y-4">
    <MailCheck size={30} className="text-mint"/>
    <h2 ref={successTitle} tabIndex={-1} className="text-lg font-bold outline-none">Kiểm tra email của bạn</h2>
    <p role="status">Đã tiếp nhận yêu cầu. Nếu email đã đăng ký, vui lòng kiểm tra hộp thư để tìm liên kết đặt lại mật khẩu.</p>
    {switchLink("login", "Quay lại đăng nhập")}
  </div>;

  function field(name: keyof Fields, label: string, placeholder: string) {
    const password = name === "password" || name === "confirmPassword";
    const Icon = password ? LockKeyhole : name === "email" ? Mail : UserRound;
    const id = "auth-" + name;
    const hint = password && !login && name === "password";
    const message = errors[name]?.message;
    return <div>
      <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
        <label htmlFor={id} className="font-bold">{label}</label>
        {login && password && switchLink("forgot", "Quên mật khẩu?")}
      </div>
      <div className={"auth-field flex items-center rounded-[10px] border px-3.5 focus-within:ring-3 focus-within:ring-primary/10 " +
        (signup ? "h-11 " : "h-12 ") +
        (message ? "border-danger" : "border-[#cfd6e1] focus-within:border-primary")}>
        <Icon size={19} className="shrink-0 text-ink/75"/>
        <input id={id} {...register(name)} readOnly={busy} placeholder={placeholder}
          aria-invalid={!!message} aria-describedby={[(hint ? "password-rule" : ""), (message ? id + "-error" : "")].join(" ").trim() || undefined}
          type={password ? shown[name] ? "text" : "password" : name === "email" ? "email" : "text"}
          autoComplete={password ? login ? "current-password" : "new-password" : name}
          className="h-full min-w-0 flex-1 px-3 py-0 text-sm outline-none! placeholder:text-ink/60"/>
        {password && <button type="button" disabled={busy} className="my-auto -mr-2 p-2 text-ink hover:text-primary"
          aria-label={(shown[name] ? "Ẩn " : "Hiện ") + label.toLowerCase()}
          onClick={() => setShown({ ...shown, [name]: !shown[name] })}>
          {shown[name] ? <EyeOff size={19}/> : <Eye size={19}/>}
        </button>}
      </div>
      {hint && <p className="mt-1 text-xs text-ink" id="password-rule">Ít nhất 8 ký tự, gồm chữ hoa, chữ thường và số.</p>}
      {message && <p className="mt-1 text-xs text-danger" role="alert" id={id + "-error"}>{message}</p>}
    </div>;
  }

  async function submit(fields: Fields) {
    if (locked.current || (modal && auth.isPending)) return;
    clearAttempt();
    const parsed = screens[mode][2].safeParse({ ...fields, token });
    if (!parsed.success) {
      for (const issue of [...parsed.error.issues].reverse()) {
        fieldError(issue.path[0] as keyof Fields, { message: issue.message });
      }
      setFocus(parsed.error.issues[0].path[0] as keyof Fields);
      return;
    }
    lock();
    try {
      if (login || signup) {
        await (login ? auth.login : auth.register)(parsed.data);
        window.location.replace(next);
        return;
      }
      await authPost(mode, parsed.data);
      if (complete || reset) {
        await auth.reload();
        router.replace(reset ? "/login" : next);
        return;
      }
      setSent(true);
    } catch (e) {
      setError(authMessage(e));
    }
    locked.current = false;
    setBusy(false);
    setModalBusy?.(false);
  }

  const action = complete ? "Lưu và tiếp tục" : mode === "forgot-password" ? "Gửi liên kết đặt lại"
    : signup && modal ? "Tạo tài khoản miễn phí" : screens[mode][0];

  return <>
    {oauthError && <p role="alert" className="mt-3 rounded-lg bg-danger-soft p-3 text-sm text-danger">
      {oauthErrors.get(oauthError) ?? "Không thể đăng nhập. Vui lòng thử lại."}
    </p>}
    <form noValidate onSubmit={event => void handleSubmit(submit)(event)} aria-busy={busy} className={signup ? "mt-3 space-y-2.5" : "mt-5 space-y-4"}>
      {signup && field("name", modal ? "Họ và tên" : "Họ tên", "Nguyễn Minh Anh")}
      {!reset && field("email", "Email", "ban@example.com")}
      {(login || signup || reset) && field("password", reset ? "Mật khẩu mới" : "Mật khẩu", login ? "Nhập mật khẩu" : "Tạo mật khẩu")}
      {(signup || reset) && field("confirmPassword", reset ? "Xác nhận mật khẩu mới" : "Xác nhận mật khẩu", "Nhập lại mật khẩu")}
      {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
      <button type="submit" disabled={busy || (!!modal && auth.isPending)}
        className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-[11px] bg-primary text-base font-bold text-white hover:bg-primary-hover disabled:opacity-60">
        {busy ? "Đang xử lý…" : action}<ArrowRight size={19}/>
      </button>
    </form>
    {(login || signup) && <SocialLogin next={next} modal={!!modal} busy={busy} start={() => lock(true)}/>}
    <div className="mt-4 text-center text-sm text-ink [&_button]:ml-1">
      {complete ? <button className={link} onClick={() => auth.logout().then(() => router.replace("/login")).catch(() => setError("Không thể đăng xuất."))}>Đăng xuất</button>
        : login ? <>Chưa có tài khoản? {switchLink("register", modal ? "Đăng ký miễn phí" : "Đăng ký")}</>
        : signup ? <>Đã có tài khoản? {switchLink("login", "Đăng nhập")}</>
        : switchLink("login", "Quay lại đăng nhập")}
    </div>
  </>;
}
