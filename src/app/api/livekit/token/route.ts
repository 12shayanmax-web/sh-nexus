import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { getCurrentUser } from "@/lib/session";
import { isSameOrigin } from "@/lib/api-utils";
export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "برای پیوستن به تماس ابتدا وارد شو." }, { status: 401 });
  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  if (!url || !apiKey || !apiSecret) return NextResponse.json({ error: "سرویس تماس هنوز پیکربندی نشده است. تنظیمات LiveKit در سرور لازم است." }, { status: 503 });
  let body: { room?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "نام اتاق نامعتبر است." }, { status: 400 }); }
  const room = (body.room || "").trim();
  if (!/^[a-zA-Z0-9_-]{3,64}$/.test(room)) return NextResponse.json({ error: "شناسه اتاق باید ۳ تا ۶۴ نویسه باشد." }, { status: 400 });
  const token = new AccessToken(apiKey, apiSecret, { identity: user.id, name: user.display_name, ttl: "1h" });
  token.addGrant({ roomJoin: true, room, canPublish: true, canSubscribe: true, canPublishData: true });
  return NextResponse.json({ url, token: await token.toJwt(), room });
}
