import { NextResponse } from "next/server";
import { getStats } from "@/lib/stats.server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getStats(), { headers: { "cache-control": "public, max-age=10" } });
  } catch (e) {
    console.error("stats", e);
    return NextResponse.json({ error: "Couldn't read Elysium right now." }, { status: 502 });
  }
}
