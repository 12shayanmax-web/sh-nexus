import "server-only";
import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";

export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try { return new URL(origin).origin === request.nextUrl.origin; }
  catch { return false; }
}
export function clientRateLimitKey(request: NextRequest, scope: string, identity: string) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || request.headers.get("x-real-ip") || "unknown";
  const digest = createHash("sha256").update(ip).digest("hex").slice(0, 32);
  return `${scope}:${digest}:${identity.slice(0, 48)}`;
}
export function publicUser(user: { id: string; username: string; display_name: string; avatar_key: string | null }) {
  return { id: user.id, username: user.username, displayName: user.display_name, avatarKey: user.avatar_key };
}
