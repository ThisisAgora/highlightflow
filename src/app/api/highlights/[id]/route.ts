import { NextResponse } from "next/server";
import { highlightPatchSchema } from "@/lib/validators";
import { parseBody, withErrorHandling } from "@/server/http";
import { deleteHighlight, updateHighlight } from "@/server/projects";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/highlights/:id { title?, startTime?, endTime?, notes?, tags? } */
export const PATCH = withErrorHandling<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const patch = await parseBody(req, highlightPatchSchema);
  return NextResponse.json(await updateHighlight(id, patch));
});

/** DELETE /api/highlights/:id */
export const DELETE = withErrorHandling<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  await deleteHighlight(id);
  return new NextResponse(null, { status: 204 });
});
