import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getAdminClient } from "@/lib/supabase-admin";
import { getCurrentUser } from "@/lib/session";
import { isSameOrigin } from "@/lib/api-utils";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  const { data, error } = await db.from("community_members")
    .select("role, community:communities!inner(id, name, description, invite_code, owner_id, created_at)")
    .eq("user_id", user.id).order("joined_at", { ascending: false });
  if (error) return NextResponse.json({ error: "دریافت کامیونیتی‌ها انجام نشد." }, { status: 500 });
  const communities = (data || []).map((row) => {
    const item = row.community as unknown as { id: string; name: string; description: string; invite_code: string; owner_id: string; created_at: string };
    return { id: item.id, name: item.name, description: item.description, createdAt: item.created_at, role: row.role,
      inviteCode: item.owner_id === user.id ? item.invite_code : null };
  });
  return NextResponse.json({ communities });
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  let body: { action?: string; name?: string; description?: string; inviteCode?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "اطلاعات نامعتبر است." }, { status: 400 }); }

  if (body.action === "join") {
    const code = (body.inviteCode || "").trim().toLowerCase();
    if (!/^[a-f0-9]{16}$/.test(code)) return NextResponse.json({ error: "کد دعوت معتبر نیست." }, { status: 400 });
    const { data: community } = await db.from("communities").select("id").eq("invite_code", code).maybeSingle();
    if (!community) return NextResponse.json({ error: "کامیونیتی با این کد پیدا نشد." }, { status: 404 });
    const { error } = await db.from("community_members").upsert({ community_id: community.id, user_id: user.id, role: "member" }, { onConflict: "community_id,user_id", ignoreDuplicates: true });
    if (error) return NextResponse.json({ error: "پیوستن به کامیونیتی انجام نشد." }, { status: 500 });
    return NextResponse.json({ communityId: community.id }, { status: 200 });
  }

  if (body.action !== "create") return NextResponse.json({ error: "عملیات نامعتبر است." }, { status: 400 });
  const name = (body.name || "").trim();
  const description = (body.description || "").trim();
  if (name.length < 2 || name.length > 60 || description.length > 240) return NextResponse.json({ error: "نام یا توضیحات کامیونیتی معتبر نیست." }, { status: 400 });
  const inviteCode = randomBytes(8).toString("hex");
  const { data: community, error } = await db.from("communities")
    .insert({ name, description, owner_id: user.id, invite_code: inviteCode })
    .select("id, name, description, invite_code, owner_id, created_at").single();
  if (error || !community) return NextResponse.json({ error: "ساخت کامیونیتی انجام نشد." }, { status: 500 });
  const { error: memberError } = await db.from("community_members").insert({ community_id: community.id, user_id: user.id, role: "owner" });
  if (memberError) return NextResponse.json({ error: "کامیونیتی ساخته شد، اما ثبت عضویت انجام نشد." }, { status: 500 });
  await db.from("channels").insert([
    { community_id: community.id, name: "general", kind: "text", position: 0 },
    { community_id: community.id, name: "voice", kind: "voice", position: 1 },
  ]);
  return NextResponse.json({ community: { id: community.id, name: community.name, description: community.description, inviteCode: community.invite_code, role: "owner" } }, { status: 201 });
}
