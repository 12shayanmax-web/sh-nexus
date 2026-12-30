import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { publicUser } from "@/lib/api-utils";
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "وارد حساب نشده‌ای." }, { status: 401 });
  return NextResponse.json({ user: publicUser(user) });
}
