import { NextResponse } from "next/server";
import { z } from "zod";
import { LIBRARY_FORMAT, libraryFileSchema } from "@/lib/library-format";
import { HttpError, parseBody, withErrorHandling } from "@/server/http";
import { exportLibrary, importLibrary } from "@/server/projects";

export const dynamic = "force-dynamic";

/** GET /api/library — the whole library as a `highlightflow-library` file. */
export const GET = withErrorHandling(async () => NextResponse.json(await exportLibrary()));

/** POST /api/library — import a library file; returns { imported, skipped }. */
export const POST = withErrorHandling(async (req) => {
  const body = await parseBody(req, z.unknown());
  if (typeof body !== "object" || body === null || (body as { format?: unknown }).format !== LIBRARY_FORMAT) {
    throw new HttpError(400, "That file isn't a HighlightFlow library backup.");
  }
  const result = libraryFileSchema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join(".")})` : "";
    throw new HttpError(400, `This library file is damaged or from a newer version${where}: ${issue?.message ?? "invalid"}`);
  }
  return NextResponse.json(await importLibrary(result.data), { status: 201 });
});
