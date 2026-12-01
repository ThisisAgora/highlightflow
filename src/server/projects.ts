import "server-only";
import type { Highlight, Prisma, VideoProject } from "@prisma/client";
import type {
  EditableHighlight,
  HighlightDTO,
  HighlightSource,
  ProjectDTO,
  ProjectSummaryDTO,
  PublicProjectDTO,
} from "@/types";
import { buildExportedProject, type ExportedProject } from "@/lib/export-format";
import {
  buildLibraryFile,
  projectFingerprint,
  type LibraryFile,
  type LibraryImportResult,
} from "@/lib/library-format";
import type { HighlightInput, HighlightPatch, SaveProjectInput } from "@/lib/validators";
import { youTubeThumbnailUrl } from "@/lib/youtube/parse";
import { canEditProject, getCurrentUser } from "./auth";
import { prisma } from "./db";
import { HttpError, notFound } from "./http";
import { secureToken } from "./tokens";
import { fetchVideoMetadata } from "./youtube-metadata";

/* ------------------------------------------------------------------ */
/* Mapping                                                             */
/* ------------------------------------------------------------------ */

function decodeTags(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((t): t is string => typeof t === "string") : [];
  } catch {
    return [];
  }
}

const encodeTags = (tags: string[]) => JSON.stringify(tags);

const toSource = (value: string): HighlightSource => (value === "ai" ? "ai" : "manual");

function toEditableHighlight(h: Highlight): EditableHighlight {
  return {
    id: h.id,
    title: h.title,
    startTime: h.startTime,
    endTime: h.endTime,
    notes: h.notes,
    tags: decodeTags(h.tags),
    source: toSource(h.source),
  };
}

function toHighlightDTO(h: Highlight): HighlightDTO {
  return { ...toEditableHighlight(h), projectId: h.projectId, sortOrder: h.sortOrder };
}

function projectBase(p: VideoProject) {
  return {
    youtubeId: p.youtubeId,
    title: p.title ?? p.videoTitle ?? "Untitled video",
    videoTitle: p.videoTitle,
    channelName: p.channelName,
    thumbnailUrl: p.thumbnailUrl,
    durationSeconds: p.durationSeconds,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
}

type ProjectWithHighlights = VideoProject & { highlights: Highlight[] };

function toProjectDTO(p: ProjectWithHighlights): ProjectDTO {
  return { ...projectBase(p), id: p.id, shareId: p.shareId, highlights: p.highlights.map(toHighlightDTO) };
}

function toPublicProjectDTO(p: ProjectWithHighlights): PublicProjectDTO {
  return { ...projectBase(p), shareId: p.shareId, highlights: p.highlights.map(toEditableHighlight) };
}

const withOrderedHighlights = {
  highlights: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
} satisfies Prisma.VideoProjectInclude;

/* ------------------------------------------------------------------ */
/* Access control                                                      */
/* ------------------------------------------------------------------ */

async function requireEditableProject(id: string): Promise<VideoProject> {
  const project = await prisma.videoProject.findUnique({ where: { id } });
  if (!project) throw notFound("Project");
  if (!canEditProject(project, await getCurrentUser())) {
    throw new HttpError(403, "You don't have permission to edit this project");
  }
  return project;
}

async function requireEditableHighlight(id: string): Promise<Highlight> {
  const highlight = await prisma.highlight.findUnique({ where: { id } });
  if (!highlight) throw notFound("Highlight");
  await requireEditableProject(highlight.projectId);
  return highlight;
}

/* ------------------------------------------------------------------ */
/* Projects                                                            */
/* ------------------------------------------------------------------ */

export async function createProject(youtubeId: string): Promise<ProjectDTO> {
  const [meta, user] = await Promise.all([fetchVideoMetadata(youtubeId), getCurrentUser()]);
  const project = await prisma.videoProject.create({
    data: {
      id: secureToken(),
      shareId: secureToken(),
      youtubeId,
      ownerId: user?.id ?? null,
      title: meta.title ?? "Untitled video",
      videoTitle: meta.title,
      channelName: meta.channelName,
      thumbnailUrl: meta.thumbnailUrl,
    },
    include: withOrderedHighlights,
  });
  return toProjectDTO(project);
}

/** Prisma create data for a project recreated from an export (always new ids). */
function importedProjectData(file: ExportedProject, ownerId: string | null): Prisma.VideoProjectCreateInput {
  return {
    id: secureToken(),
    shareId: secureToken(),
    youtubeId: file.video.youtubeId,
    ownerId,
    title: file.project.title,
    videoTitle: file.video.title ?? null,
    channelName: file.video.channelName ?? null,
    thumbnailUrl: youTubeThumbnailUrl(file.video.youtubeId),
    durationSeconds: file.video.durationSeconds ?? null,
    highlights: {
      create: file.highlights.map((h, sortOrder) => ({
        title: h.title,
        startTime: h.startTime,
        endTime: h.endTime,
        sortOrder,
        notes: h.notes,
        tags: encodeTags(h.tags),
        source: h.source,
      })),
    },
  };
}

/** Recreates a project from an exported `.highlights.json` file (new ids). */
export async function importProject(file: ExportedProject): Promise<ProjectDTO> {
  const user = await getCurrentUser();
  const project = await prisma.videoProject.create({
    data: importedProjectData(file, user?.id ?? null),
    include: withOrderedHighlights,
  });
  return toProjectDTO(project);
}

/* ------------------------------------------------------------------ */
/* Whole library                                                       */
/* ------------------------------------------------------------------ */

async function libraryProjects(): Promise<ExportedProject[]> {
  const user = await getCurrentUser();
  const projects = await prisma.videoProject.findMany({
    where: { ownerId: user?.id ?? null },
    orderBy: { createdAt: "asc" },
    include: withOrderedHighlights,
  });
  return projects.map((p) =>
    buildExportedProject({
      title: p.title ?? p.videoTitle ?? "Untitled video",
      youtubeId: p.youtubeId,
      videoTitle: p.videoTitle,
      channelName: p.channelName,
      durationSeconds: p.durationSeconds,
      highlights: p.highlights.map(toEditableHighlight),
    }),
  );
}

/** Every project in the library, with highlights, notes and tags. */
export async function exportLibrary(): Promise<LibraryFile> {
  const file = buildLibraryFile([]);
  return { ...file, projects: await libraryProjects() };
}

/**
 * Adds every project in a library file, skipping ones already in the library
 * (same video, title and highlights). All-or-nothing: one transaction.
 */
export async function importLibrary(file: LibraryFile): Promise<LibraryImportResult> {
  const user = await getCurrentUser();
  const seen = new Set((await libraryProjects()).map(projectFingerprint));

  const toCreate: ExportedProject[] = [];
  for (const entry of file.projects) {
    const fingerprint = projectFingerprint(entry);
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint); // also skips duplicates within the file
    toCreate.push(entry);
  }

  await prisma.$transaction(
    async (tx) => {
      for (const entry of toCreate) {
        await tx.videoProject.create({ data: importedProjectData(entry, user?.id ?? null) });
      }
    },
    { timeout: 120_000 },
  );

  return { imported: toCreate.length, skipped: file.projects.length - toCreate.length };
}

/** Returns the project for editing, or null if missing / not permitted. */
export async function getProject(id: string): Promise<ProjectDTO | null> {
  const project = await prisma.videoProject.findUnique({ where: { id }, include: withOrderedHighlights });
  if (!project || !canEditProject(project, await getCurrentUser())) return null;
  return toProjectDTO(project);
}

export async function getProjectOrThrow(id: string): Promise<ProjectDTO> {
  await requireEditableProject(id);
  const project = await getProject(id);
  if (!project) throw notFound("Project");
  return project;
}

/** Public read-only lookup for share links. */
export async function getPublicProject(shareId: string): Promise<PublicProjectDTO | null> {
  const project = await prisma.videoProject.findUnique({ where: { shareId }, include: withOrderedHighlights });
  return project ? toPublicProjectDTO(project) : null;
}

export async function listProjects(limit = 500): Promise<ProjectSummaryDTO[]> {
  const user = await getCurrentUser();
  const projects = await prisma.videoProject.findMany({
    where: { ownerId: user?.id ?? null },
    orderBy: { updatedAt: "desc" },
    take: limit,
    include: { _count: { select: { highlights: true } } },
  });
  return projects.map((p) => ({ ...projectBase(p), id: p.id, highlightCount: p._count.highlights }));
}

export async function updateProjectMeta(
  id: string,
  data: { title?: string; durationSeconds?: number },
): Promise<ProjectDTO> {
  await requireEditableProject(id);
  const project = await prisma.videoProject.update({ where: { id }, data, include: withOrderedHighlights });
  return toProjectDTO(project);
}

export async function deleteProject(id: string): Promise<void> {
  await requireEditableProject(id);
  await prisma.videoProject.delete({ where: { id } });
}

/**
 * Replaces the project's highlight list with `input.highlights` (in order) in a
 * single transaction. Highlights are matched by id: existing ones are updated,
 * new ones are created with the client-generated id, missing ones are deleted.
 */
export async function saveProject(id: string, input: SaveProjectInput): Promise<ProjectDTO> {
  await requireEditableProject(id);

  const project = await prisma.$transaction(async (tx) => {
    // Optimistic concurrency: claim the project only if nobody saved it since
    // this editor's last load/save. Done as a conditional write so the check
    // and the claim happen atomically under SQLite's write lock.
    if (input.expectedUpdatedAt) {
      const claimed = await tx.videoProject.updateMany({
        where: { id, updatedAt: new Date(input.expectedUpdatedAt) },
        data: { updatedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new HttpError(409, "This project was changed in another window since you opened it.");
      }
    }

    const existing = await tx.highlight.findMany({ where: { projectId: id }, select: { id: true } });
    const existingIds = new Set(existing.map((h) => h.id));
    const keepIds = input.highlights.flatMap((h) => (h.id && existingIds.has(h.id) ? [h.id] : []));

    await tx.highlight.deleteMany({ where: { projectId: id, id: { notIn: keepIds } } });

    for (const [index, h] of input.highlights.entries()) {
      const data = {
        title: h.title,
        startTime: h.startTime,
        endTime: h.endTime,
        sortOrder: index,
        notes: h.notes,
        tags: encodeTags(h.tags),
        source: h.source,
      };
      if (h.id && existingIds.has(h.id)) {
        await tx.highlight.update({ where: { id: h.id }, data });
      } else {
        await tx.highlight.create({ data: { ...data, id: h.id, projectId: id } });
      }
    }

    return tx.videoProject.update({
      where: { id },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.durationSeconds !== undefined && { durationSeconds: input.durationSeconds }),
        updatedAt: new Date(),
      },
      include: withOrderedHighlights,
    });
  });

  return toProjectDTO(project);
}

/* ------------------------------------------------------------------ */
/* Highlights (granular API)                                           */
/* ------------------------------------------------------------------ */

export async function listHighlights(projectId: string): Promise<HighlightDTO[]> {
  return (await getProjectOrThrow(projectId)).highlights;
}

export async function createHighlight(projectId: string, input: HighlightInput): Promise<HighlightDTO> {
  await requireEditableProject(projectId);
  const last = await prisma.highlight.findFirst({
    where: { projectId },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });
  const highlight = await prisma.highlight.create({
    data: {
      id: input.id,
      projectId,
      title: input.title,
      startTime: input.startTime,
      endTime: input.endTime,
      sortOrder: (last?.sortOrder ?? -1) + 1,
      notes: input.notes,
      tags: encodeTags(input.tags),
      source: input.source,
    },
  });
  await touchProject(projectId);
  return toHighlightDTO(highlight);
}

export async function updateHighlight(id: string, patch: HighlightPatch): Promise<HighlightDTO> {
  const current = await requireEditableHighlight(id);
  const startTime = patch.startTime ?? current.startTime;
  const endTime = patch.endTime ?? current.endTime;
  if (endTime <= startTime) throw new HttpError(400, "End time must be after start time");

  const highlight = await prisma.highlight.update({
    where: { id },
    data: {
      ...(patch.title !== undefined && { title: patch.title }),
      ...(patch.notes !== undefined && { notes: patch.notes }),
      ...(patch.tags !== undefined && { tags: encodeTags(patch.tags) }),
      startTime,
      endTime,
    },
  });
  await touchProject(highlight.projectId);
  return toHighlightDTO(highlight);
}

export async function deleteHighlight(id: string): Promise<void> {
  const highlight = await requireEditableHighlight(id);
  await prisma.highlight.delete({ where: { id } });
  await touchProject(highlight.projectId);
}

export async function reorderHighlights(projectId: string, ids: string[]): Promise<HighlightDTO[]> {
  await requireEditableProject(projectId);
  const existing = await prisma.highlight.findMany({ where: { projectId }, select: { id: true } });
  const existingIds = new Set(existing.map((h) => h.id));
  if (ids.length !== existingIds.size || new Set(ids).size !== ids.length || !ids.every((id) => existingIds.has(id))) {
    throw new HttpError(400, "`ids` must list every highlight in the project exactly once");
  }
  await prisma.$transaction(
    ids.map((id, sortOrder) => prisma.highlight.update({ where: { id }, data: { sortOrder } })),
  );
  await touchProject(projectId);
  return listHighlights(projectId);
}

async function touchProject(id: string) {
  await prisma.videoProject.update({ where: { id }, data: { updatedAt: new Date() } });
}
