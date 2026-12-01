import { NextResponse } from "next/server";
import { z } from "zod";
import { parseExportFile } from "@/lib/export-format";
import { HttpError, parseBody, withErrorHandling } from "@/server/http";
import { importProject } from "@/server/projects";

/** POST /api/projects/import — body is an exported `.highlights.json` file (v1 or v2). */
export const POST = withErrorHandling(async (req) => {
  const parsed = parseExportFile(await parseBody(req, z.unknown()));
  if (!parsed.ok) throw new HttpError(400, parsed.error);
  return NextResponse.json(await importProject(parsed.value), { status: 201 });
});
