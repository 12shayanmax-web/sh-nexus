import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import { clientRateLimitKey, isSameOrigin } from "@/lib/api-utils";

export const runtime = "nodejs";

const ROOM_PATTERN = /^[a-zA-Z0-9_-]{3,64}$/;
const MAX_DISPLAY_NAME = 32;\nconst RATE_LIMIT_WINDOW_MS = 60_000;\nconst RATE_LIMIT_MAX = 12;\nconst rateLimits = new Map<string, { count: number; resetAt: number }>();

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "درخواست از مبدأ نامعتبر پذیرفته نشد." }, { status: 403 });
  }

  const key = clientRateLimitKey(request, "livekit-token", "guest");\n  const now = Date.now();\n  const current = rateLimits.get(key);\n  if (current && current.resetAt > now && current.count >= RATE_LIMIT_MAX) {\n    return NextResponse.json({ error: "درخواست‌های ورود بیش از حد مجاز است؛ یک دقیقه دیگر دوباره تلاش کن." }, { status: 429, headers: { "Cache-Control": "no-store" } });\n  }\n  if (!current || current.resetAt <= now) rateLimits.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });\n  else current.count += 1;\n  if (rateLimits.size > 2000) {\n    for (const [entry, value] of rateLimits) if (value.resetAt <= now) rateLimits.delete(entry);\n  }\n\n  const url = process.env.LIVEKIT_URL?.trim();
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();

  if (!url || !apiKey || !apiSecret) {
    return NextResponse.json(
      { error: "تنظیمات LiveKit در سرور کامل نیست. متغیرهای محیطی را بررسی کن." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!/^wss:\/\//i.test(url)) {
    return NextResponse.json(
      { error: "آدرس LiveKit معتبر نیست؛ آدرس LiveKit Cloud باید با wss:// شروع شود." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: { room?: unknown; name?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "درخواست معتبر نیست." }, { status: 400 });
  }

  const room = typeof body.room === "string" ? body.room.trim() : "";
  if (!ROOM_PATTERN.test(room)) {
    return NextResponse.json({ error: "شناسه اتاق باید ۳ تا ۶۴ نویسه انگلیسی، عدد، خط تیره یا زیرخط باشد." }, { status: 400 });
  }

  const rawName = typeof body.name === "string" ? body.name : "";
  const name = rawName.replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, MAX_DISPLAY_NAME) || "مهمان";
  const identity = `guest_${randomUUID()}`;

  try {
    const accessToken = new AccessToken(apiKey, apiSecret, {
      identity,
      name,
      ttl: "15m",
    });

    accessToken.addGrant({
      room,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    });

    const token = await accessToken.toJwt();

    return NextResponse.json(
      { url, token, identity, name, expiresIn: 900 },
      { headers: { "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" } },
    );
  } catch (error) {
    console.error("LiveKit token generation failed:", error);
    return NextResponse.json(
      { error: "ساخت توکن تماس انجام نشد. تنظیمات LiveKit را در سرور بررسی کن." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
