"use client";

import { authNext } from "@/lib/page-access";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Compass, Eye, EyeOff, MailCheck, MapPin } from "lucide-react";
import { authPost, useAuth } from "@/components/providers/AuthProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { FormField } from "@/components/ui/FormField";
import { SafeImage } from "@/components/ui/SafeImage";
import { loginSchema, registerSchema, forgotSchema, resetSchema, completeProfileSchema, verifySchema } from "@/lib/validation/auth";

const screens = {
  login: ["Đăng nhập", "Tiếp tục lên kế hoạch cho chuyến đi của bạn.", loginSchema],
  register: ["Tạo tài khoản", "Cùng bạn bè lên lịch trình và chia sẻ chi phí.", registerSchema],
  "forgot-password": ["Quên mật khẩu?", "Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.", forgotSchema],
  "reset-password": ["Đặt lại mật khẩu", "Chọn mật khẩu mới cho tài khoản TravelPlan.", resetSchema],
  "complete-profile": ["Bổ sung email", "Tài khoản bạn dùng để đăng nhập chưa cung cấp email. TravelPlan cần email để xác minh và khôi phục tài khoản.", completeProfileSchema],
  "verify-email": ["Xác minh email", "", verifySchema],
} as const;
type Mode = keyof typeof screens;
type Fields = { name: string; email: string; password: string; confirmPassword: string };
const oauthErrors = new Map([
  ["oauth_not_configured", "Chưa cấu hình đăng nhập bằng nhà cung cấp này. Vui lòng dùng email."],
  ["oauth_state", "Phiên xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại."],
  ["oauth_cancelled", "Bạn đã hủy đăng nhập. Hãy thử lại khi sẵn sàng."],
  ["oauth_failed", "Không thể đăng nhập qua tài khoản liên kết. Vui lòng thử lại."],
  ["email_exists", "Email này đã được đăng ký bằng phương thức khác. Vui lòng đăng nhập bằng mật khẩu hoặc phương thức đã dùng trước đó."],
]);
const invalidLink = "Liên kết không hợp lệ hoặc đã hết hạn.";
const link = "font-semibold text-primary hover:underline";
const secondary = "flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 font-semibold hover:bg-primary-soft";

function Brand() {
  return <Link href="/" className="inline-flex items-center gap-2 text-xl font-bold"><Compass size={20} />TravelPlan</Link>;
}

function Verification({ token }: { token: string | null }) {
  const { user, reload } = useAuth();
  const [status, setStatus] = useState("Đang xác minh email…");
  const [done, setDone] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const task = verifySchema.safeParse({ token }).success
      ? authPost("verify-email", { token }) : Promise.reject(new Error(invalidLink));
    task.then(() => {
      setStatus("Email đã được xác minh thành công."); setDone(true); void reload();
    }).catch(error => setStatus(error instanceof TypeError ? "Không thể kết nối. Vui lòng thử lại." : error.message || invalidLink));
  }, [token, reload]);
  return <div className="mt-5 space-y-5">
    <p role="status">{status}</p>
    {!done && user?.email && !user.emailVerifiedAt && <Button onClick={async () => {
      try { setStatus((await authPost("resend-verification")).message ?? "Đã gửi lại."); }
      catch { setStatus("Chưa thể gửi lại liên kết. Vui lòng thử sau."); }
    }}>Gửi lại liên kết xác minh</Button>}
    <Link className={secondary} href={user ? "/workspace" : "/login"}>{user ? "Mở lịch trình" : "Đăng nhập"}</Link>
  </div>;
}

function AuthForm({ mode, next, token }: { mode: Mode; next: string; token: string | null }) {
  const auth = useAuth();
  const router = useRouter();
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [shown, setShown] = useState<Partial<Record<keyof Fields, boolean>>>({});
  const { register, handleSubmit, setError: fieldError, formState: { errors, isSubmitting } } = useForm<Fields>();
  const login = mode === "login";
  const signup = mode === "register";
  const reset = mode === "reset-password";
  const complete = mode === "complete-profile";
  const query = "?next=" + encodeURIComponent(next);

  if (reset && !verifySchema.safeParse({ token }).success) return <div className="mt-6 space-y-5">
    <p role="alert" className="text-danger">{invalidLink}</p>
    <Link className={secondary} href="/forgot-password">Yêu cầu liên kết mới</Link>
  </div>;
  if (sent) return <div className="mt-6 space-y-4">
    <MailCheck size={20} className="text-mint" />
    <p role="status">{sent}</p><p className="text-muted">Vui lòng kiểm tra hộp thư của bạn.</p>
    <Link className={secondary} href="/login">Về trang đăng nhập</Link>
  </div>;

  function secret(name: "password" | "confirmPassword", label: string) {
    return <div className="relative">
      <FormField label={label} error={errors[name]?.message}>
        <Input {...register(name)} type={shown[name] ? "text" : "password"} aria-label={label}
          autoComplete={login ? "current-password" : "new-password"} className="h-11 pr-11!" />
      </FormField>
      <button type="button" aria-label={(shown[name] ? "Ẩn " : "Hiện ") + label.toLowerCase()}
        className="absolute top-6 right-0 p-3 text-muted hover:text-primary"
        onClick={() => setShown({ ...shown, [name]: !shown[name] })}>
        {shown[name] ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>;
  }

  const submit = handleSubmit(async fields => {
    setError("");
    const parsed = screens[mode][2].safeParse({ ...fields, token });
    if (!parsed.success) {
      for (const issue of [...parsed.error.issues].reverse()) {
        fieldError(issue.path[0] as keyof Fields, { message: issue.message });
      }
      return;
    }
    try {
      if (login || signup) {
        await (login ? auth.login : auth.register)(parsed.data);
        window.location.replace(next);
      } else {
        const result = await authPost(mode, parsed.data);
        if (complete) { await auth.reload(); router.replace(next); }
        else if (reset) { await auth.reload(); router.replace("/login"); }
        else setSent(result.message ?? "Đã tiếp nhận yêu cầu.");
      }
    } catch (e) {
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : "Không thể kết nối. Vui lòng thử lại.");
    }
  });

  return <>
    <form className="mt-6 space-y-4" noValidate onSubmit={submit}>
      {signup && <FormField label="Họ tên" error={errors.name?.message}>
        <Input className="h-11" autoComplete="name" placeholder="Nguyễn Minh Anh" {...register("name")} />
      </FormField>}
      {!reset && <FormField label="Email" error={errors.email?.message}>
        <Input type="email" className="h-11" placeholder="ban@example.com" autoComplete="email" {...register("email")} />
      </FormField>}
      {(login || signup || reset) && secret("password", reset ? "Mật khẩu mới" : "Mật khẩu")}
      {(signup || reset) && <>
        <p className="-mt-2 text-xs text-muted">Ít nhất 8 ký tự, gồm chữ hoa, chữ thường và số.</p>
        {secret("confirmPassword", reset ? "Xác nhận mật khẩu mới" : "Xác nhận mật khẩu")}
      </>}
      {login && <div className="text-right"><Link className={link} href="/forgot-password">Quên mật khẩu?</Link></div>}
      {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-danger">{error}</p>}
      <Button type="submit" disabled={isSubmitting} className="h-11 w-full">
        {isSubmitting ? "Đang xử lý…" : complete ? "Lưu và tiếp tục" : mode === "forgot-password" ? "Gửi liên kết đặt lại" : screens[mode][0]}
      </Button>
    </form>
    {(login || signup) && <>
      <div className="my-5 flex items-center gap-3 text-xs text-muted"><hr className="flex-1 border-border" />Hoặc tiếp tục với<hr className="flex-1 border-border" /></div>
      <div className="grid grid-cols-2 gap-3">
        {["Google", "Facebook"].map(label => <a key={label} className={secondary} href={"/api/auth/" + label.toLowerCase() + query}>
          <span aria-hidden className="grid size-5 place-items-center rounded-full bg-primary-soft text-sm font-bold text-primary">{label === "Google" ? "G" : "f"}</span>{label}
        </a>)}
      </div>
      <p className="mt-6 text-center text-muted">{login ? "Chưa có tài khoản? " : "Đã có tài khoản? "}
        <Link className={link} href={(login ? "/register" : "/login") + query}>{login ? "Đăng ký" : "Đăng nhập"}</Link>
      </p>
    </>}
    {complete ? <button className={link + " mt-5 w-full"} onClick={() => auth.logout().then(() => router.replace("/login")).catch(() => setError("Không thể đăng xuất."))}>Đăng xuất</button>
      : !login && !signup && <Link className={link + " mt-5 block text-center"} href="/login">Quay lại đăng nhập</Link>}
  </>;
}

export function AuthScreen({ mode }: { mode: Mode }) {
  const params = useSearchParams();
  const next = authNext(params.get("next"));
  const token = params.get("token");
  const split = mode === "login" || mode === "register";
  const error = params.get("error");
  const [title, description] = screens[mode];
  return <div className={split ? "grid min-h-dvh lg:grid-cols-2" : "grid min-h-dvh place-items-center"}>
    {split && <aside className="relative hidden overflow-hidden lg:block">
      <SafeImage src="/images/trips/heritage.jpg" alt="Khung cảnh di sản Việt Nam" className="absolute! inset-0" />
      <div className="absolute inset-0 flex flex-col items-start justify-between bg-linear-to-t from-text/90 via-text/25 to-text/55 p-14 text-card">
        <Brand />
        <div className="max-w-md pb-10">
          <p className="mb-4 flex items-center gap-2 text-sm font-semibold"><MapPin size={18} />Hội An, Việt Nam</p>
          <p className="text-4xl leading-tight font-bold tracking-tight min-[1280px]:text-5xl">Cùng lên lịch.<br />Cùng khám phá.</p>
        </div>
      </div>
    </aside>}
    <div className="grid w-full place-items-center px-5 py-4">
      <Card className="w-full max-w-[456px] px-7 py-6 sm:px-9">
        <div className={"mb-6 text-primary " + (split ? "lg:hidden" : "")}><Brand /></div>
        <h1 className="text-[26px] font-bold tracking-tight">{title}</h1>
        {description && <p className="mt-2 leading-relaxed text-muted">{description}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-danger-soft p-3 text-danger">{oauthErrors.get(error) ?? "Không thể đăng nhập. Vui lòng thử lại."}</p>}
        {mode === "verify-email" ? <Verification key={token} token={token} /> : <AuthForm key={token} mode={mode} next={next} token={token} />}
      </Card>
    </div>
  </div>;
}
