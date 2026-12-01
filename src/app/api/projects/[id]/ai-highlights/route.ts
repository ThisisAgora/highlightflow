import { NextResponse } from "next/server";
import { getHighlightGenerator, getTranscriptProvider, type HighlightCategory } from "@/server/ai";
import { HttpError, withErrorHandling } from "@/server/http";
import { getProjectOrThrow } from "@/server/projects";

type Ctx = { params: Promise<{ id: string }> };

const DEFAULT_CATEGORIES: HighlightCategory[] = ["key_concept", "main_argument", "action_item", "summary_moment"];

/**
 * POST /api/projects/:id/ai-highlights
 *
 * Extension point: returns suggested highlights (not saved) for the editor to
 * review. Responds 501 until a transcript provider and generator are registered
 * in src/server/ai/index.ts.
 */
export const POST = withErrorHandling<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  const project = await getProjectOrThrow(id);

  const transcripts = getTranscriptProvider();
  const generator = getHighlightGenerator();
  if (!transcripts || !generator) {
    throw new HttpError(501, "AI highlight generation isn't available yet.");
  }

  const transcript = await transcripts.fetchTranscript(project.youtubeId);
  const highlights = await generator.generate({
    youtubeId: project.youtubeId,
    videoTitle: project.videoTitle,
    durationSeconds: project.durationSeconds,
    transcript,
    categories: DEFAULT_CATEGORIES,
  });

  return NextResponse.json({ highlights });
});
