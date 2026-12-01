import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectViewer } from "@/components/viewer/project-viewer";
import { formatDuration, totalDuration } from "@/lib/time";
import { pluralize } from "@/lib/utils";
import { getPublicProject } from "@/server/projects";

type Props = { params: Promise<{ shareId: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shareId } = await params;
  const project = await getPublicProject(shareId);
  if (!project) return { title: "Highlights not found" };

  const description = `${pluralize(project.highlights.length, "highlight")} · ${formatDuration(
    totalDuration(project.highlights),
  )} from “${project.videoTitle ?? project.title}”${project.channelName ? ` by ${project.channelName}` : ""}.`;

  return {
    title: project.title,
    description,
    openGraph: {
      title: `${project.title} — highlights`,
      description,
      images: project.thumbnailUrl ? [{ url: project.thumbnailUrl }] : undefined,
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function SharedHighlightsPage({ params }: Props) {
  const { shareId } = await params;
  const project = await getPublicProject(shareId);
  if (!project) notFound();
  return <ProjectViewer project={project} />;
}
