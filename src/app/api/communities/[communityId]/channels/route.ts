import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase-admin";
import { getCurrentUser } from "@/lib/session";
import { isSameOrigin } from "@/lib/api-utils";

type Context = { params: Promise<{ communityId: string }> };
async function membership(db: NonNullable<ReturnType<typeof getAdminClient>>, communityId: string, userId: string) {
  return db.from("community_members").select("role").eq("community_id", communityId).eq("user_id", userId).maybeSingle();
}
export async function GET(_request: NextRequest, context: Context) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  const { communityId } = await context.params;
  const { data: member } = await membership(db, communityId, user.id);
  if (!member) return NextResponse.json({ error: "به این کامیونیتی دسترسی نداری." }, { status: 403 });
  const { data, error } = await db.from("channels").select("id, name, kind, position").eq("community_id", communityId).order("position");
  if (error) return NextResponse.json({ error: "دریافت کانال‌ها انجام نشد." }, { status: 500 });
  return NextResponse.json({ channels: data || [], canManage: ["owner", "admin"].includes(member.role) });
}
export async function POST(request: NextRequest, context: Context) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  const { communityId } = await context.params;
  const { data: member } = await membership(db, communityId, user.id);
  if (!member || !["owner", "admin"].includes(member.role)) return NextResponse.json({ error: "اجازه مدیریت کانال‌ها را نداری." }, { status: 403 });
  let body: { name?: string; kind?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "اطلاعات نامعتبر است." }, { status: 400 }); }
  const name = (body.name || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/-+/g, "-");
  const kind = body.kind || "text";
  if (!/^[a-z0-9_-]{1,50}$/.test(name) || !["text", "voice", "video", "gaming"].includes(kind)) return NextResponse.json({ error: "نام یا نوع کانال معتبر نیست." }, { status: 400 });
  const { data, error } = await db.from("channels").insert({ community_id: communityId, name, kind }).select("id, name, kind, position").single();
  if (error) return NextResponse.json({ error: "ساخت کانال انجام نشد." }, { status: 500 });
  return NextResponse.json({ channel: data }, { status: 201 });
}
