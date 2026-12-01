import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Readiness probe used by the desktop shell before it shows the window. */
export function GET() {
  return NextResponse.json({ ok: true });
}
