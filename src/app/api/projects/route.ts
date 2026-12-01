import { NextResponse } from "next/server";
import { extractYouTubeId } from "@/lib/youtube/parse";
import { createProjectSchema } from "@/lib/validators";
import { HttpError, parseBody, withErrorHandling } from "@/server/http";
import { createProject, listProjects } from "@/server/projects";

/** GET /api/projects — recent projects for the current user. */
export const GET = withErrorHandling(async () => {
  return NextResponse.json({ projects: await listProjects() });
});

/** POST /api/projects { url } — create a project from a YouTube URL. */
export const POST = withErrorHandling(async (req) => {
  const { url } = await parseBody(req, createProjectSchema);
  const youtubeId = extractYouTubeId(url);
  if (!youtubeId) throw new HttpError(400, "That doesn't look like a YouTube video URL");
  const project = await createProject(youtubeId);
  return NextResponse.json(project, { status: 201 });
});
