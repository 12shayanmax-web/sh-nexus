import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  const livekitConfigured = Boolean(
    process.env.LIVEKIT_URL?.trim() &&
    process.env.LIVEKIT_API_KEY?.trim() &&
    process.env.LIVEKIT_API_SECRET?.trim(),
  );

  return NextResponse.json(
    {
      ok: true,
      app: "NEXUS",
      version: "1.1.0",
      services: { livekit: livekitConfigured ? "configured" : "missing_environment" },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
