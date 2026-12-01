import { NextResponse } from "next/server";
import { reorderSchema } from "@/lib/validators";
import { parseBody, withErrorHandling } from "@/server/http";
import { reorderHighlights } from "@/server/projects";

type Ctx = { params: Promise<{ id: string }> };

/** PUT /api/projects/:id/highlights/reorder { ids: string[] } */
export const PUT = withErrorHandling<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const { ids } = await parseBody(req, reorderSchema);
  return NextResponse.json({ highlights: await reorderHighlights(id, ids) });
});
