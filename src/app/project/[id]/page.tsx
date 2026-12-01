import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectEditor } from "@/components/editor/project-editor";
import { getProject } from "@/server/projects";
import { isDesktop } from "@/server/runtime";

type Props = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const project = await getProject(id);
  return {
    title: project ? (isDesktop() ? project.title : `Editing: ${project.title}`) : "Project not found",
    robots: { index: false, follow: false },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { id } = await params;
  const project = await getProject(id);
  if (!project) notFound();
  return <ProjectEditor project={project} desktop={isDesktop()} />;
}
