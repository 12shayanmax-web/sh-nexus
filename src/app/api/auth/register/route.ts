import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getAdminClient } from "@/lib/supabase-admin";
import { clientRateLimitKey, isSameOrigin, publicUser } from "@/lib/api-utils";
import { createSession } from "@/lib/session";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "اتصال دیتابیس هنوز تنظیم نشده است." }, { status: 503 });
  let body: { username?: string; password?: string; displayName?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "اطلاعات ارسالی نامعتبر است." }, { status: 400 }); }
  const username = (body.username || "").trim().toLowerCase();
  const password = body.password || "";
  const displayName = (body.displayName || username).trim();
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return NextResponse.json({ error: "نام کاربری باید ۳ تا ۲۴ نویسه و شامل حروف انگلیسی، عدد یا زیرخط باشد." }, { status: 400 });
  if (password.length < 10 || password.length > 72) return NextResponse.json({ error: "رمز عبور باید حداقل ۱۰ و حداکثر ۷۲ نویسه باشد." }, { status: 400 });
  if (displayName.length < 2 || displayName.length > 32) return NextResponse.json({ error: "نام نمایشی باید بین ۲ تا ۳۲ نویسه باشد." }, { status: 400 });

  const { data: allowed, error: rateError } = await db.rpc("consume_auth_attempt", {
    p_key: clientRateLimitKey(request, "register", username), p_max_attempts: 6, p_window_seconds: 900,
  });
  if (rateError) return NextResponse.json({ error: "محدودکنندهٔ درخواست آماده نیست؛ مهاجرت دیتابیس را اجرا کن." }, { status: 503 });
  if (allowed !== true) return NextResponse.json({ error: "تعداد تلاش‌ها زیاد شده است. کمی بعد دوباره امتحان کن." }, { status: 429 });

  const passwordHash = await bcrypt.hash(password, 12);
  const { data: profile, error } = await db.from("profiles").insert({
    username, display_name: displayName, password_hash: passwordHash, avatar_key: "orbit",
  }).select("id, username, display_name, avatar_key").single();
  if (error || !profile) {
    if (error?.code === "23505") return NextResponse.json({ error: "این نام کاربری قبلاً استفاده شده است." }, { status: 409 });
    return NextResponse.json({ error: "ساخت حساب انجام نشد. تنظیمات دیتابیس را بررسی کن." }, { status: 500 });
  }
  try { await createSession(profile.id); }
  catch { return NextResponse.json({ error: "حساب ساخته شد، اما ورود خودکار انجام نشد. دوباره وارد شو." }, { status: 500 }); }
  return NextResponse.json({ user: publicUser(profile) }, { status: 201 });
}
