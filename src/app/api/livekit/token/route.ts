import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST() {
  return NextResponse.json(
    { error: "تماس واقعی بین کاربران تا زمان اتصال دیتابیس و احراز هویت امن غیرفعال است. پیش‌نمایش محلی همچنان در دسترس است." },
    { status: 503 },
  );
}
