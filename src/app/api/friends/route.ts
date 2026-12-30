import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase-admin";
import { getCurrentUser } from "@/lib/session";
import { isSameOrigin } from "@/lib/api-utils";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  const { data, error } = await db.from("friendships")
    .select("id, status, requester_id, addressee_id, requester:profiles!friendships_requester_id_fkey(id, username, display_name, avatar_key), addressee:profiles!friendships_addressee_id_fkey(id, username, display_name, avatar_key)")
    .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "دریافت فهرست دوستان انجام نشد." }, { status: 500 });
  return NextResponse.json({ friendships: data || [] });
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  let body: { username?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "اطلاعات نامعتبر است." }, { status: 400 }); }
  const username = (body.username || "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(username)) return NextResponse.json({ error: "نام کاربری معتبر نیست." }, { status: 400 });
  const { data: rateAllowed, error: rateError } = await db.rpc("consume_auth_attempt", {
    p_key: `friend:${user.id}`, p_max_attempts: 10, p_window_seconds: 3600,
  });
  if (rateError) return NextResponse.json({ error: "محدودکنندهٔ درخواست آماده نیست." }, { status: 503 });
  if (rateAllowed !== true) return NextResponse.json({ error: "درخواست‌های دوستی زیادی فرستادی. کمی بعد دوباره امتحان کن." }, { status: 429 });
  const { data: target } = await db.from("profiles").select("id, username").eq("username", username).maybeSingle();
  if (!target) return NextResponse.json({ error: "کاربری با این نام پیدا نشد." }, { status: 404 });
  if (target.id === user.id) return NextResponse.json({ error: "نمی‌توانی خودت را اضافه کنی." }, { status: 400 });
  const { data: existing } = await db.from("friendships").select("id, status")
    .or(`and(requester_id.eq.${user.id},addressee_id.eq.${target.id}),and(requester_id.eq.${target.id},addressee_id.eq.${user.id})`)
    .maybeSingle();
  if (existing) return NextResponse.json({ error: existing.status === "accepted" ? "این کاربر از قبل در فهرست دوستانت است." : "درخواست دوستی از قبل ثبت شده است." }, { status: 409 });
  const { error } = await db.from("friendships").insert({ requester_id: user.id, addressee_id: target.id, status: "pending" });
  if (error) return NextResponse.json({ error: "ثبت درخواست دوستی انجام نشد." }, { status: 500 });
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  let body: { friendshipId?: string; action?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "اطلاعات نامعتبر است." }, { status: 400 }); }
  if (body.action !== "accept" || !body.friendshipId) return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  const { data, error } = await db.from("friendships").update({ status: "accepted" })
    .eq("id", body.friendshipId).eq("addressee_id", user.id).eq("status", "pending")
    .select("id").maybeSingle();
  if (error || !data) return NextResponse.json({ error: "درخواست پیدا نشد یا قبلاً بررسی شده است." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
