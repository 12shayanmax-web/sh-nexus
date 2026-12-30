"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, LoaderCircle, LockKeyhole, Sparkles, UserRound, FlaskConical } from "lucide-react";
import { demoAuthenticate, demoQuickLogin } from "@/lib/demo-store";

type Mode = "login" | "register";
export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const isRegister = mode === "register";
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setBusy(true);
    try {
      const response = await fetch(`/api/auth/${isRegister ? "register" : "login"}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, displayName }),
      });
      const result = await response.json();
      if (response.status === 503) {
        await demoAuthenticate(isRegister ? "register" : "login", { username, password, displayName });
        router.replace("/workspace"); router.refresh();
        return;
      }
      if (!response.ok) { setError(result.error || "ورود انجام نشد. دوباره تلاش کن."); return; }
      router.replace("/workspace"); router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ارتباط با سرور برقرار نشد. اتصال اینترنت را بررسی کن.");
    } finally { setBusy(false); }
  }

  return (
    <main className="auth-page">
      <div className="auth-glow auth-glow-one" /><div className="auth-glow auth-glow-two" />
      <div className="auth-layout">
        <section className="auth-promo">
          <Link href="/" className="brand-lockup"><span className="brand-mark">N</span><span>NEXUS<span className="brand-dot">.</span></span></Link>
          <div className="auth-promo-copy">
            <span className="eyebrow"><Sparkles size={14} /> فضای تازه برای ارتباط</span>
            <h1>همه ارتباطاتت،<br /><span>یک‌جا.</span></h1>
            <p>با دوستات حرف بزن، دورهمی بساز و برای بازی بعدی هماهنگ شو.</p>
            <div className="auth-promo-points"><span><i /> گفت‌وگوهای ساده و سریع</span><span><i /> تماس و دورهمی آنلاین</span><span><i /> یک تجربه هماهنگ در همه دستگاه‌ها</span></div>
          </div>
          <div className="auth-promo-footer">Created by <strong>Shayan_ZP</strong></div>
        </section>
        <section className="auth-card-wrap"><div className="auth-card">
          <div className="auth-card-heading"><span className="auth-icon"><LockKeyhole size={20} /></span><div>
            <h2>{isRegister ? "به NEXUS خوش اومدی" : "خوش برگشتی"}</h2>
            <p>{isRegister ? "حساب خودت رو بساز و شروع کن." : "برای ادامه وارد حساب خودت شو."}</p>
          </div></div>
          <form onSubmit={handleSubmit} className="auth-form">
            {isRegister && <label className="field"><span>نام نمایشی</span><div className="field-control"><UserRound size={17} /><input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="مثلاً شایان" autoComplete="nickname" maxLength={32} required /></div></label>}
            <label className="field"><span>نام کاربری</span><div className="field-control"><span className="field-at">@</span><input value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))} placeholder="username" autoComplete="username" minLength={3} maxLength={24} required /></div>{isRegister && <small>۳ تا ۲۴ حرف انگلیسی، عدد یا زیرخط</small>}</label>
            <label className="field"><span>رمز عبور</span><div className="field-control"><LockKeyhole size={17} /><input value={password} onChange={(e) => setPassword(e.target.value)} type={showPassword ? "text" : "password"} placeholder="رمز عبور" autoComplete={isRegister ? "new-password" : "current-password"} minLength={isRegister ? 10 : 1} maxLength={72} required /><button type="button" className="visibility-button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "مخفی کردن رمز" : "نمایش رمز"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>{isRegister && <small>برای امنیت، حداقل ۱۰ نویسه انتخاب کن.</small>}</label>
            {error && <div className="form-error" role="alert">{error}</div>}
            <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={18} /> : <>{isRegister ? "ساخت حساب" : "ورود به NEXUS"} <ArrowLeft size={17} /></>}</button>
            <button className="secondary-button demo-login-button" type="button" onClick={() => {
              demoQuickLogin();
              router.replace("/workspace"); router.refresh();
            }}><FlaskConical size={16} /> ورود سریع به محیط آزمایشی</button>
          </form>
          <div className="auth-switch">{isRegister ? "قبلاً حساب ساختی؟" : "هنوز حساب نداری؟"}<Link href={isRegister ? "/login" : "/register"}>{isRegister ? "وارد شو" : "ساخت حساب"}</Link></div>
          <div className="auth-security-note"><LockKeyhole size={13} /> بدون دیتابیس: ورود آزمایشی روی همین مرورگر ذخیره می‌شود.</div>
        </div></section>
      </div>
    </main>
  );
}
