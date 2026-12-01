import { NextResponse } from "next/server";
import { z } from "zod";
import { exportFileSchema } from "@/lib/export-format";
import { HttpError, parseBody, withErrorHandling } from "@/server/http";
import { importProject } from "@/server/projects";

/** POST /api/projects/import — body is an exported `.highlights.json` file. */
export const POST = withErrorHandling(async (req) => {
  const body = await parseBody(req, z.unknown());
  if (typeof body !== "object" || body === null || (body as { format?: unknown }).format !== "highlightflow") {
    throw new HttpError(400, "That file isn't a HighlightFlow export.");
  }
  const result = exportFileSchema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join(".")})` : "";
    throw new HttpError(400, `This highlights file is damaged or from a newer version${where}: ${issue?.message ?? "invalid"}`);
  }
  return NextResponse.json(await importProject(result.data), { status: 201 });
});
