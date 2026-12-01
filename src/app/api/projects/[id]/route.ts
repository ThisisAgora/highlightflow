import { NextResponse } from "next/server";
import { saveProjectSchema, updateProjectSchema } from "@/lib/validators";
import { parseBody, withErrorHandling } from "@/server/http";
import { deleteProject, getProjectOrThrow, saveProject, updateProjectMeta } from "@/server/projects";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/projects/:id — full editable project. */
export const GET = withErrorHandling<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  return NextResponse.json(await getProjectOrThrow(id));
});

/** PATCH /api/projects/:id { title?, durationSeconds? } — update metadata. */
export const PATCH = withErrorHandling<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const data = await parseBody(req, updateProjectSchema);
  return NextResponse.json(await updateProjectMeta(id, data));
});

/** PUT /api/projects/:id { title?, durationSeconds?, highlights[] } — save the whole document. */
export const PUT = withErrorHandling<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const input = await parseBody(req, saveProjectSchema);
  return NextResponse.json(await saveProject(id, input));
});

/** DELETE /api/projects/:id */
export const DELETE = withErrorHandling<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  await deleteProject(id);
  return new NextResponse(null, { status: 204 });
});
