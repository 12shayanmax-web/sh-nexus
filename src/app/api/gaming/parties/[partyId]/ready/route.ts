import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase-admin";
import { getCurrentUser } from "@/lib/session";
import { isSameOrigin } from "@/lib/api-utils";

export async function POST(request: NextRequest, context: { params: Promise<{ partyId: string }> }) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  const { partyId } = await context.params;
  const { data: member } = await db.from("gaming_party_members").select("is_ready").eq("party_id", partyId).eq("user_id", user.id).maybeSingle();
  if (!member) return NextResponse.json({ error: "ابتدا باید عضو گروه شوی." }, { status: 403 });
  const { error } = await db.from("gaming_party_members").update({ is_ready: !member.is_ready }).eq("party_id", partyId).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "تغییر وضعیت انجام نشد." }, { status: 500 });
  return NextResponse.json({ isReady: !member.is_ready });
}
