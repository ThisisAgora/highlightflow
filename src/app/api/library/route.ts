import { NextResponse } from "next/server";
import { z } from "zod";
import { buildLibraryFile, parseLibraryFile } from "@/lib/library-format";
import { HttpError, parseBody, withErrorHandling } from "@/server/http";
import { exportLibrary, importLibrary } from "@/server/projects";

export const dynamic = "force-dynamic";

/** GET /api/library — the whole library as a `highlightflow-library` (v2) file. */
export const GET = withErrorHandling(async () => NextResponse.json(buildLibraryFile(await exportLibrary())));

/** POST /api/library — import a library file (v1 or v2); returns { imported, skipped }. */
export const POST = withErrorHandling(async (req) => {
  const parsed = parseLibraryFile(await parseBody(req, z.unknown()));
  if (!parsed.ok) throw new HttpError(400, parsed.error);
  return NextResponse.json(await importLibrary(parsed.value), { status: 201 });
});
