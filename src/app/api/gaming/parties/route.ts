import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase-admin";
import { getCurrentUser } from "@/lib/session";
import { isSameOrigin } from "@/lib/api-utils";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  const { data, error } = await db.from("gaming_parties")
    .select("id, game_title, note, status, created_at, creator:profiles!gaming_parties_creator_id_fkey(username, display_name), members:gaming_party_members(user_id, is_ready, profile:profiles!gaming_party_members_user_id_fkey(username, display_name))")
    .eq("status", "open").order("created_at", { ascending: false }).limit(30);
  if (error) return NextResponse.json({ error: "دریافت گروه‌های بازی انجام نشد." }, { status: 500 });
  return NextResponse.json({ parties: data || [] });
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  let body: { gameTitle?: string; note?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "اطلاعات نامعتبر است." }, { status: 400 }); }
  const gameTitle = (body.gameTitle || "").trim();
  const note = (body.note || "").trim();
  const { data: rateAllowed, error: rateError } = await db.rpc("consume_auth_attempt", {
    p_key: `party-create:${user.id}`, p_max_attempts: 6, p_window_seconds: 3600,
  });
  if (rateError) return NextResponse.json({ error: "محدودکنندهٔ درخواست آماده نیست." }, { status: 503 });
  if (rateAllowed !== true) return NextResponse.json({ error: "تعداد گروه‌های ساخته‌شده در این ساعت زیاد است." }, { status: 429 });
  if (gameTitle.length < 2 || gameTitle.length > 50 || note.length > 180) return NextResponse.json({ error: "نام بازی یا توضیحات معتبر نیست." }, { status: 400 });
  const { data: party, error } = await db.from("gaming_parties").insert({ creator_id: user.id, game_title: gameTitle, note, status: "open" }).select("id").single();
  if (error || !party) return NextResponse.json({ error: "ساخت گروه بازی انجام نشد." }, { status: 500 });
  const { error: memberError } = await db.from("gaming_party_members").insert({ party_id: party.id, user_id: user.id, is_ready: true });
  if (memberError) return NextResponse.json({ error: "گروه ساخته شد اما عضویت ثبت نشد." }, { status: 500 });
  return NextResponse.json({ partyId: party.id }, { status: 201 });
}
