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
  let body: { username?: string; password?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "اطلاعات ارسالی نامعتبر است." }, { status: 400 }); }

  const username = (body.username || "").trim().toLowerCase();
  const password = body.password || "";
  if (!/^[a-z0-9_]{3,24}$/.test(username) || password.length < 1 || password.length > 72) {
    return NextResponse.json({ error: "نام کاربری یا رمز عبور درست نیست." }, { status: 400 });
  }
  const { data: allowed, error: rateError } = await db.rpc("consume_auth_attempt", {
    p_key: clientRateLimitKey(request, "login", username), p_max_attempts: 12, p_window_seconds: 900,
  });
  if (rateError) return NextResponse.json({ error: "محدودکنندهٔ درخواست آماده نیست؛ مهاجرت دیتابیس را اجرا کن." }, { status: 503 });
  if (allowed !== true) return NextResponse.json({ error: "تعداد تلاش‌ها زیاد شده است. کمی بعد دوباره امتحان کن." }, { status: 429 });

  const { data: profile } = await db.from("profiles")
    .select("id, username, display_name, avatar_key, password_hash")
    .eq("username", username).maybeSingle();
  const valid = profile ? await bcrypt.compare(password, profile.password_hash) : false;
  if (!profile || !valid) return NextResponse.json({ error: "نام کاربری یا رمز عبور درست نیست." }, { status: 401 });
  try { await createSession(profile.id); }
  catch { return NextResponse.json({ error: "ساخت نشست امن انجام نشد. دوباره تلاش کن." }, { status: 500 }); }
  return NextResponse.json({ user: publicUser(profile) });
}
