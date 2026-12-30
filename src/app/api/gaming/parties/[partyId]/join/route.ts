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
  const { data: party } = await db.from("gaming_parties").select("id, status").eq("id", partyId).maybeSingle();
  if (!party || party.status !== "open") return NextResponse.json({ error: "این گروه دیگر فعال نیست." }, { status: 404 });
  const { error } = await db.from("gaming_party_members").upsert({ party_id: partyId, user_id: user.id, is_ready: false }, { onConflict: "party_id,user_id" });
  if (error) return NextResponse.json({ error: "پیوستن به گروه انجام نشد." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
