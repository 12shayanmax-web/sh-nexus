import "server-only";
import { cookies } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { getAdminClient } from "@/lib/supabase-admin";

export type SafeUser = {
  id: string;
  username: string;
  display_name: string;
  avatar_key: string | null;
};

const COOKIE_NAME = process.env.NEXUS_SESSION_COOKIE || "nexus_session";
const SESSION_DAYS = 30;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function getCurrentUser(): Promise<SafeUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const db = getAdminClient();
  if (!token || !db) return null;

  const { data, error } = await db.from("sessions")
    .select("user_id, profile:profiles!sessions_user_id_fkey(id, username, display_name, avatar_key)")
    .eq("token_hash", hashToken(token))
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  if (error || !data) return null;
  const row = data as unknown as { profile: SafeUser | null };
  return row.profile ?? null;
}

export async function createSession(userId: string) {
  const db = getAdminClient();
  if (!db) throw new Error("DATABASE_NOT_CONFIGURED");
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const { error } = await db.from("sessions").insert({
    user_id: userId, token_hash: hashToken(token), expires_at: expiresAt.toISOString(),
  });
  if (error) throw error;
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", expires: expiresAt,
  });
}

export async function destroyCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  const db = getAdminClient();
  if (token && db) await db.from("sessions").delete().eq("token_hash", hashToken(token));
  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", maxAge: 0,
  });
}
