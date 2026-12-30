import { NextRequest, NextResponse } from "next/server";
import { getAdminClient } from "@/lib/supabase-admin";
import { getCurrentUser } from "@/lib/session";
import { isSameOrigin } from "@/lib/api-utils";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  const db = getAdminClient();
  if (!db) return NextResponse.json({ error: "دیتابیس تنظیم نشده است." }, { status: 503 });
  const { data: rows, error } = await db.from("conversation_members")
    .select("conversation_id, conversation:conversations!inner(id, title, kind, updated_at)")
    .eq("user_id", user.id).order("joined_at", { ascending: false });
  if (error) return NextResponse.json({ error: "دریافت گفت‌وگوها انجام نشد." }, { status: 500 });

  const conversations = await Promise.all((rows || []).map(async (row) => {
    const conversation = row.conversation as unknown as { id: string; title: string | null; kind: string; updated_at: string };
    const [last, peers] = await Promise.all([
      db.from("messages").select("content, created_at").eq("conversation_id", conversation.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      db.from("conversation_members").select("profile:profiles!conversation_members_user_id_fkey(id, username, display_name, avatar_key)").eq("conversation_id", conversation.id).neq("user_id", user.id),
    ]);
    const peer = peers.data?.[0]?.profile as unknown as { id: string; username: string; display_name: string; avatar_key: string | null } | undefined;
    return {
      id: conversation.id, title: conversation.title || peer?.display_name || peer?.username || "گفت‌وگو",
      kind: conversation.kind, updatedAt: conversation.updated_at,
      peer: peer ? { id: peer.id, username: peer.username, displayName: peer.display_name, avatarKey: peer.avatar_key } : null,
      lastMessage: last.data?.content || "", lastMessageAt: last.data?.created_at || conversation.updated_at,
    };
  }));
  return NextResponse.json({ conversations });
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
  const { data: target } = await db.from("profiles").select("id").eq("username", username).maybeSingle();
  if (!target || target.id === user.id) return NextResponse.json({ error: "کاربر پیدا نشد." }, { status: 404 });
  const { data: friendship } = await db.from("friendships").select("id").eq("status", "accepted")
    .or(`and(requester_id.eq.${user.id},addressee_id.eq.${target.id}),and(requester_id.eq.${target.id},addressee_id.eq.${user.id})`)
    .maybeSingle();
  if (!friendship) return NextResponse.json({ error: "برای شروع گفت‌وگو، ابتدا باید درخواست دوستی پذیرفته شود." }, { status: 403 });
  const { data: conversationId, error } = await db.rpc("create_direct_conversation", {
    p_user_id: user.id, p_other_user_id: target.id,
  });
  if (error || !conversationId) return NextResponse.json({ error: "ساخت گفت‌وگو انجام نشد." }, { status: 500 });
  return NextResponse.json({ conversationId }, { status: 201 });
}
