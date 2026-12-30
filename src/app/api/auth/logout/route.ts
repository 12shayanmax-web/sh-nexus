import { NextRequest, NextResponse } from "next/server";
import { isSameOrigin } from "@/lib/api-utils";
import { destroyCurrentSession } from "@/lib/session";
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 403 });
  await destroyCurrentSession();
  return NextResponse.json({ ok: true });
}
