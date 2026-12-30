import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase-admin";
import { getCurrentUser } from "@/lib/session";
import { isSameOrigin } from "@/lib/api-utils";

type Context = { params: Promise<{ conversationId: string }> };
async function isMember(db: NonNullable<ReturnType<typeof getAdminClient>>, conversationId: string, userId: string) {
  const { data } = await db.from("conversation_members").select("conversation_id")
    .eq("conversation_id", conversationId).eq("user_id", userId).maybeSingle();
  return Boolean(data);
}

export async function GET(_request: NextRequest, context: Context) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  const { conversationId } = await context.params;
  if (!await isMember(db, conversationId, user.id)) return NextResponse.json({ error: "به این گفت‌وگو دسترسی نداری." }, { status: 403 });
  const { data, error } = await db.from("messages")
    .select("id, content, created_at, sender_id, sender:profiles!messages_sender_id_fkey(username, display_name, avatar_key)")
    .eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(100);
  if (error) return NextResponse.json({ error: "دریافت پیام‌ها انجام نشد." }, { status: 500 });
  return NextResponse.json({ messages: data || [] });
}

export async function POST(request: NextRequest, context: Context) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  const { conversationId } = await context.params;
  if (!await isMember(db, conversationId, user.id)) return NextResponse.json({ error: "به این گفت‌وگو دسترسی نداری." }, { status: 403 });
  let body: { content?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "اطلاعات نامعتبر است." }, { status: 400 }); }
  const content = (body.content || "").trim();
  if (!content || content.length > 4000) return NextResponse.json({ error: "پیام باید بین ۱ تا ۴۰۰۰ نویسه باشد." }, { status: 400 });
  const { data: rateAllowed, error: rateError } = await db.rpc("consume_auth_attempt", {
    p_key: `dm:${user.id}`, p_max_attempts: 35, p_window_seconds: 60,
  });
  if (rateError) return NextResponse.json({ error: "محدودکنندهٔ پیام آماده نیست." }, { status: 503 });
  if (rateAllowed !== true) return NextResponse.json({ error: "تعداد پیام‌ها در مدت کوتاه زیاد شده است." }, { status: 429 });
  const { data, error } = await db.from("messages").insert({
    conversation_id: conversationId, sender_id: user.id, content,
  }).select("id, content, created_at, sender_id, sender:profiles!messages_sender_id_fkey(username, display_name, avatar_key)").single();
  if (error) return NextResponse.json({ error: "ارسال پیام انجام نشد." }, { status: 500 });
  await db.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", conversationId);
  return NextResponse.json({ message: data }, { status: 201 });
}
