import { NextResponse } from "next/server";
import { notFound, withErrorHandling } from "@/server/http";
import { getPublicProject } from "@/server/projects";

type Ctx = { params: Promise<{ shareId: string }> };

/** GET /api/share/:shareId — public, read-only project (no edit id exposed). */
export const GET = withErrorHandling<Ctx>(async (_req, { params }) => {
  const { shareId } = await params;
  const project = await getPublicProject(shareId);
  if (!project) throw notFound("Project");
  return NextResponse.json(project);
});
