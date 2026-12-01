import { NextResponse } from "next/server";
import { highlightInputSchema } from "@/lib/validators";
import { parseBody, withErrorHandling } from "@/server/http";
import { createHighlight, listHighlights } from "@/server/projects";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id/highlights */
export const GET = withErrorHandling<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  return NextResponse.json({ highlights: await listHighlights(id) });
});

/** POST /api/projects/:id/highlights — append a highlight. */
export const POST = withErrorHandling<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const input = await parseBody(req, highlightInputSchema);
  return NextResponse.json(await createHighlight(id, input), { status: 201 });
});
