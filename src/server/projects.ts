import "server-only";
import type { Collection, Moment, Prisma, Video } from "@prisma/client";
import type {
  EditableHighlight,
  HighlightDTO,
  HighlightSource,
  LibraryMomentDTO,
  LibraryVideoDTO,
  ProjectDTO,
  ProjectSummaryDTO,
  PublicProjectDTO,
} from "@/types";
import type { ExportedProject } from "@/lib/export-format";
import {
  collectionFingerprint,
  momentFingerprint,
  type LibraryData,
  type LibraryImportResult,
  type LibraryMoment,
} from "@/lib/library-format";
import type { HighlightInput, HighlightPatch, SaveProjectInput } from "@/lib/validators";
import { youTubeThumbnailUrl } from "@/lib/youtube/parse";
import { canEditProject, getCurrentUser } from "./auth";
import { prisma } from "./db";
import { HttpError, notFound } from "./http";
import { deleteUnusedTags, setMomentTags, tagKey } from "./tags";
import { secureToken } from "./tokens";
import { fetchVideoMetadata } from "./youtube-metadata";

/*
 * The UI's "project" is a Collection: an ordered list of Moments on one Video.
 * Moments are stored once and may sit in several collections; tags are shared
 * across the library. Editor URLs use the collection id, share links its shareId.
 */

type Tx = Prisma.TransactionClient;

/* ------------------------------------------------------------------ */
/* Mapping                                                             */
/* ------------------------------------------------------------------ */

const momentInclude = {
  tags: { include: { tag: true }, orderBy: { tag: { key: "asc" } } },
} satisfies Prisma.MomentInclude;

type MomentWithTags = Prisma.MomentGetPayload<{ include: typeof momentInclude }>;

const collectionInclude = {
  video: true,
  items: { orderBy: { sortOrder: "asc" }, include: { moment: { include: momentInclude } } },
} satisfies Prisma.CollectionInclude;

type CollectionFull = Prisma.CollectionGetPayload<{ include: typeof collectionInclude }>;

const toSource = (value: string): HighlightSource => (value === "ai" ? "ai" : "manual");

function toEditableHighlight(m: MomentWithTags): EditableHighlight {
  return {
    id: m.id,
    title: m.title,
    startTime: m.startTime,
    endTime: m.endTime,
    notes: m.notes,
    tags: m.tags.map((t) => t.tag.name),
    source: toSource(m.source),
  };
}

function toHighlightDTO(m: MomentWithTags, projectId: string, sortOrder: number): HighlightDTO {
  return { ...toEditableHighlight(m), projectId, sortOrder };
}

function requireVideo<T extends Collection & { video: Video | null }>(c: T): T & { video: Video } {
  if (!c.video) throw new HttpError(409, "This collection isn't linked to a video");
  return c as T & { video: Video };
}

function projectBase(c: Collection & { video: Video }) {
  return {
    youtubeId: c.video.youtubeId,
    title: c.title,
    description: c.description,
    videoNotes: c.video.notes,
    videoTitle: c.video.title,
    channelName: c.video.channelName,
    thumbnailUrl: c.video.thumbnailUrl,
    durationSeconds: c.video.durationSeconds,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

function toProjectDTO(collection: CollectionFull): ProjectDTO {
  const c = requireVideo(collection);
  return {
    ...projectBase(c),
    id: c.id,
    shareId: c.shareId,
    highlights: c.items.map((item, i) => toHighlightDTO(item.moment, c.id, i)),
  };
}

function toPublicProjectDTO(collection: CollectionFull): PublicProjectDTO {
  const c = requireVideo(collection);
  return { ...projectBase(c), shareId: c.shareId, highlights: c.items.map((item) => toEditableHighlight(item.moment)) };
}

/* ------------------------------------------------------------------ */
/* Access control                                                      */
/* ------------------------------------------------------------------ */

async function requireEditableCollection(id: string): Promise<Collection> {
  const collection = await prisma.collection.findUnique({ where: { id } });
  if (!collection) throw notFound("Project");
  if (!canEditProject(collection, await getCurrentUser())) {
    throw new HttpError(403, "You don't have permission to edit this project");
  }
  return collection;
}

/** A moment is editable through any collection that holds it and that the user may edit. */
async function requireEditableMoment(id: string): Promise<{ moment: MomentWithTags; collectionId: string }> {
  const moment = await prisma.moment.findUnique({
    where: { id },
    include: { ...momentInclude, collections: { include: { collection: true } } },
  });
  if (!moment) throw notFound("Highlight");
  const user = await getCurrentUser();
  const editable = moment.collections.find((item) => canEditProject(item.collection, user));
  if (!editable) throw new HttpError(403, "You don't have permission to edit this highlight");
  return { moment, collectionId: editable.collectionId };
}

/* ------------------------------------------------------------------ */
/* Videos & moments                                                    */
/* ------------------------------------------------------------------ */

interface VideoFields {
  youtubeId: string;
  title?: string | null;
  channelName?: string | null;
  durationSeconds?: number | null;
  notes?: string;
}

/**
 * The library's row for a YouTube video, created if needed. Existing metadata
 * and notes are kept; only gaps are filled from `fields`.
 */
async function findOrCreateVideo(tx: Tx, fields: VideoFields): Promise<Video> {
  const existing = await tx.video.findUnique({ where: { youtubeId: fields.youtubeId } });
  if (!existing) {
    return tx.video.create({
      data: {
        youtubeId: fields.youtubeId,
        title: fields.title ?? null,
        channelName: fields.channelName ?? null,
        thumbnailUrl: youTubeThumbnailUrl(fields.youtubeId),
        durationSeconds: fields.durationSeconds ?? null,
        notes: fields.notes ?? "",
      },
    });
  }
  const gaps: Prisma.VideoUpdateInput = {};
  if (!existing.title && fields.title) gaps.title = fields.title;
  if (!existing.channelName && fields.channelName) gaps.channelName = fields.channelName;
  if (!existing.durationSeconds && fields.durationSeconds) gaps.durationSeconds = fields.durationSeconds;
  if (!existing.notes && fields.notes) gaps.notes = fields.notes;
  return Object.keys(gaps).length ? tx.video.update({ where: { id: existing.id }, data: gaps }) : existing;
}

type MomentContent = Pick<HighlightInput, "title" | "startTime" | "endTime" | "notes" | "tags" | "source">;

async function createMoment(tx: Tx, videoId: string, m: MomentContent, id?: string): Promise<Moment> {
  const moment = await tx.moment.create({
    data: {
      ...(id && { id }),
      videoId,
      title: m.title,
      startTime: m.startTime,
      endTime: m.endTime,
      notes: m.notes,
      source: m.source,
    },
  });
  await setMomentTags(tx, moment.id, m.tags);
  return moment;
}

const sameTags = (a: readonly string[], b: readonly string[]) => {
  const keys = (list: readonly string[]) => [...new Set(list.map(tagKey))].sort().join("\n");
  return keys(a) === keys(b);
};

/**
 * Deletes moments that no collection holds any more (from `candidates`), then
 * tags nothing uses. Keeps the library free of orphans after removals.
 */
async function deleteOrphans(tx: Tx, candidates: readonly string[]) {
  if (candidates.length) {
    await tx.moment.deleteMany({ where: { id: { in: [...candidates] }, collections: { none: {} } } });
  }
  await deleteUnusedTags(tx);
}

/* ------------------------------------------------------------------ */
/* Projects (collections)                                              */
/* ------------------------------------------------------------------ */

export async function createProject(youtubeId: string): Promise<ProjectDTO> {
  const user = await getCurrentUser();
  const known = await prisma.video.findUnique({ where: { youtubeId } });
  const meta = known?.title ? null : await fetchVideoMetadata(youtubeId);

  const collection = await prisma.$transaction(async (tx) => {
    const video = await findOrCreateVideo(tx, { youtubeId, title: meta?.title, channelName: meta?.channelName });
    return tx.collection.create({
      data: {
        id: secureToken(),
        shareId: secureToken(),
        ownerId: user?.id ?? null,
        title: video.title ?? "Untitled video",
        videoId: video.id,
      },
      include: collectionInclude,
    });
  });
  return toProjectDTO(collection);
}

/** Recreates a project from an exported `.highlights.json` file (new ids; the video is shared if already in the library). */
export async function importProject(file: ExportedProject): Promise<ProjectDTO> {
  const user = await getCurrentUser();
  const collection = await prisma.$transaction(async (tx) => {
    const video = await findOrCreateVideo(tx, file.video);
    const created = await tx.collection.create({
      data: {
        id: secureToken(),
        shareId: secureToken(),
        ownerId: user?.id ?? null,
        title: file.collection.title,
        description: file.collection.description,
        videoId: video.id,
      },
    });
    for (const [sortOrder, m] of file.moments.entries()) {
      const moment = await createMoment(tx, video.id, m);
      await tx.collectionItem.create({ data: { collectionId: created.id, momentId: moment.id, sortOrder } });
    }
    return tx.collection.findUniqueOrThrow({ where: { id: created.id }, include: collectionInclude });
  });
  return toProjectDTO(collection);
}

/** Returns the project for editing, or null if missing / not permitted. */
export async function getProject(id: string): Promise<ProjectDTO | null> {
  const collection = await prisma.collection.findUnique({ where: { id }, include: collectionInclude });
  if (!collection?.video || !canEditProject(collection, await getCurrentUser())) return null;
  return toProjectDTO(collection);
}

export async function getProjectOrThrow(id: string): Promise<ProjectDTO> {
  await requireEditableCollection(id);
  const project = await getProject(id);
  if (!project) throw notFound("Project");
  return project;
}

/** Public read-only lookup for share links. */
export async function getPublicProject(shareId: string): Promise<PublicProjectDTO | null> {
  const collection = await prisma.collection.findUnique({ where: { shareId }, include: collectionInclude });
  return collection?.video ? toPublicProjectDTO(collection) : null;
}

export async function listProjects(limit = 500): Promise<ProjectSummaryDTO[]> {
  const user = await getCurrentUser();
  const collections = await prisma.collection.findMany({
    where: { ownerId: user?.id ?? null, videoId: { not: null } },
    orderBy: { updatedAt: "desc" },
    take: limit,
    include: { video: true, _count: { select: { items: true } } },
  });
  return collections.map((c) => ({ ...projectBase(requireVideo(c)), id: c.id, highlightCount: c._count.items }));
}

export async function updateProjectMeta(
  id: string,
  data: { title?: string; description?: string; durationSeconds?: number },
): Promise<ProjectDTO> {
  const current = await requireEditableCollection(id);
  const collection = await prisma.$transaction(async (tx) => {
    if (data.durationSeconds !== undefined && current.videoId) {
      await tx.video.update({ where: { id: current.videoId }, data: { durationSeconds: data.durationSeconds } });
    }
    return tx.collection.update({
      where: { id },
      data: {
        ...(data.title !== undefined && { title: data.title }),
        ...(data.description !== undefined && { description: data.description }),
        updatedAt: new Date(),
      },
      include: collectionInclude,
    });
  });
  return toProjectDTO(collection);
}

/**
 * Deletes the collection. Its moments go too unless another collection still
 * holds them; the video goes if nothing refers to it and it has no notes.
 */
export async function deleteProject(id: string): Promise<void> {
  const collection = await requireEditableCollection(id);
  await prisma.$transaction(async (tx) => {
    const items = await tx.collectionItem.findMany({ where: { collectionId: id }, select: { momentId: true } });
    await tx.collection.delete({ where: { id } });
    await deleteOrphans(
      tx,
      items.map((i) => i.momentId),
    );
    if (collection.videoId) {
      await tx.video.deleteMany({
        where: { id: collection.videoId, notes: "", moments: { none: {} }, collections: { none: {} } },
      });
    }
  });
}

/**
 * Saves the editor's whole document in one transaction: the collection's
 * moments, in order. Moments are matched by id — existing ones are updated
 * (only if something changed), new ones created with the client's id, and ones
 * no longer listed are removed from this collection (and deleted if no other
 * collection holds them).
 */
export async function saveProject(id: string, input: SaveProjectInput): Promise<ProjectDTO> {
  const current = await requireEditableCollection(id);
  const videoId = current.videoId;
  if (!videoId) throw new HttpError(409, "This collection isn't linked to a video");

  const ids = input.highlights.flatMap((h) => (h.id ? [h.id] : []));
  if (new Set(ids).size !== ids.length) throw new HttpError(400, "A highlight is listed twice");

  const collection = await prisma.$transaction(async (tx) => {
    // Optimistic concurrency: claim the collection only if nobody saved it since
    // this editor's last load/save. Done as a conditional write so the check
    // and the claim happen atomically under SQLite's write lock.
    if (input.expectedUpdatedAt) {
      const claimed = await tx.collection.updateMany({
        where: { id, updatedAt: new Date(input.expectedUpdatedAt) },
        data: { updatedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new HttpError(409, "This project was changed in another window since you opened it.");
      }
    }

    const previous = await tx.collectionItem.findMany({ where: { collectionId: id }, select: { momentId: true } });
    const existing = new Map(
      (await tx.moment.findMany({ where: { id: { in: ids } }, include: momentInclude })).map((m) => [m.id, m]),
    );
    for (const m of existing.values()) {
      if (m.videoId !== videoId) throw new HttpError(400, "A highlight belongs to a different video");
    }

    await tx.collectionItem.deleteMany({ where: { collectionId: id } });

    const kept = new Set<string>();
    for (const [sortOrder, h] of input.highlights.entries()) {
      const found = h.id ? existing.get(h.id) : undefined;
      let momentId: string;
      if (found) {
        momentId = found.id;
        const changed =
          found.title !== h.title ||
          found.startTime !== h.startTime ||
          found.endTime !== h.endTime ||
          found.notes !== h.notes ||
          found.source !== h.source;
        if (changed) {
          await tx.moment.update({
            where: { id: found.id },
            data: { title: h.title, startTime: h.startTime, endTime: h.endTime, notes: h.notes, source: h.source },
          });
        }
        if (!sameTags(found.tags.map((t) => t.tag.name), h.tags)) await setMomentTags(tx, found.id, h.tags);
      } else {
        momentId = (await createMoment(tx, videoId, h, h.id)).id;
      }
      kept.add(momentId);
      await tx.collectionItem.create({ data: { collectionId: id, momentId, sortOrder } });
    }

    await deleteOrphans(
      tx,
      previous.map((p) => p.momentId).filter((m) => !kept.has(m)),
    );

    const videoChanges: Prisma.VideoUpdateInput = {};
    if (input.durationSeconds !== undefined) videoChanges.durationSeconds = input.durationSeconds;
    if (input.videoNotes !== undefined) {
      const video = await tx.video.findUniqueOrThrow({ where: { id: videoId }, select: { notes: true } });
      if (video.notes !== input.videoNotes) videoChanges.notes = input.videoNotes;
    }
    if (Object.keys(videoChanges).length) await tx.video.update({ where: { id: videoId }, data: videoChanges });

    return tx.collection.update({
      where: { id },
      data: {
        ...(input.title !== undefined && { title: input.title }),
        ...(input.description !== undefined && { description: input.description }),
        updatedAt: new Date(),
      },
      include: collectionInclude,
    });
  });

  return toProjectDTO(collection);
}

/* ------------------------------------------------------------------ */
/* Highlights (granular API)                                           */
/* ------------------------------------------------------------------ */

export async function listHighlights(projectId: string): Promise<HighlightDTO[]> {
  return (await getProjectOrThrow(projectId)).highlights;
}

/** Adds a new moment to the end of the collection. */
export async function createHighlight(projectId: string, input: HighlightInput): Promise<HighlightDTO> {
  const collection = await requireEditableCollection(projectId);
  const videoId = collection.videoId;
  if (!videoId) throw new HttpError(409, "This collection isn't linked to a video");

  return prisma.$transaction(async (tx) => {
    const last = await tx.collectionItem.findFirst({
      where: { collectionId: projectId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    const sortOrder = (last?.sortOrder ?? -1) + 1;
    const moment = await createMoment(tx, videoId, input, input.id);
    await tx.collectionItem.create({ data: { collectionId: projectId, momentId: moment.id, sortOrder } });
    await touchCollections(tx, [projectId]);
    const full = await tx.moment.findUniqueOrThrow({ where: { id: moment.id }, include: momentInclude });
    return toHighlightDTO(full, projectId, sortOrder);
  });
}

/** Edits a moment — in every collection that holds it. */
export async function updateHighlight(id: string, patch: HighlightPatch): Promise<HighlightDTO> {
  const { moment: current, collectionId } = await requireEditableMoment(id);
  const startTime = patch.startTime ?? current.startTime;
  const endTime = patch.endTime !== undefined ? patch.endTime : current.endTime;
  if (endTime !== null && endTime <= startTime) throw new HttpError(400, "End time must be after start time");

  return prisma.$transaction(async (tx) => {
    await tx.moment.update({
      where: { id },
      data: {
        ...(patch.title !== undefined && { title: patch.title }),
        ...(patch.notes !== undefined && { notes: patch.notes }),
        startTime,
        endTime,
      },
    });
    if (patch.tags !== undefined) {
      await setMomentTags(tx, id, patch.tags);
      await deleteUnusedTags(tx);
    }
    await touchCollections(tx, await collectionsHolding(tx, id));
    const item = await tx.collectionItem.findUniqueOrThrow({
      where: { collectionId_momentId: { collectionId, momentId: id } },
    });
    const full = await tx.moment.findUniqueOrThrow({ where: { id }, include: momentInclude });
    return toHighlightDTO(full, collectionId, item.sortOrder);
  });
}

/** Deletes a moment everywhere (from every collection that holds it). */
export async function deleteHighlight(id: string): Promise<void> {
  await requireEditableMoment(id);
  await prisma.$transaction(async (tx) => {
    const holders = await collectionsHolding(tx, id);
    await tx.moment.delete({ where: { id } });
    await deleteUnusedTags(tx);
    await touchCollections(tx, holders);
  });
}

export async function reorderHighlights(projectId: string, ids: string[]): Promise<HighlightDTO[]> {
  await requireEditableCollection(projectId);
  const existing = await prisma.collectionItem.findMany({ where: { collectionId: projectId }, select: { momentId: true } });
  const existingIds = new Set(existing.map((i) => i.momentId));
  if (ids.length !== existingIds.size || new Set(ids).size !== ids.length || !ids.every((id) => existingIds.has(id))) {
    throw new HttpError(400, "`ids` must list every highlight in the project exactly once");
  }
  await prisma.$transaction(async (tx) => {
    for (const [sortOrder, momentId] of ids.entries()) {
      await tx.collectionItem.update({
        where: { collectionId_momentId: { collectionId: projectId, momentId } },
        data: { sortOrder },
      });
    }
    await touchCollections(tx, [projectId]);
  });
  return listHighlights(projectId);
}

async function collectionsHolding(tx: Tx, momentId: string): Promise<string[]> {
  const items = await tx.collectionItem.findMany({ where: { momentId }, select: { collectionId: true } });
  return items.map((i) => i.collectionId);
}

async function touchCollections(tx: Tx, ids: readonly string[]) {
  if (ids.length) await tx.collection.updateMany({ where: { id: { in: [...ids] } }, data: { updatedAt: new Date() } });
}

/**
 * Everything for the Library view: every moment (newest first) with its video,
 * tags and the projects that hold it, plus every video with its notes.
 */
export async function getLibraryView(): Promise<{ moments: LibraryMomentDTO[]; videos: LibraryVideoDTO[] }> {
  const user = await getCurrentUser();
  const [moments, videos] = await Promise.all([
    prisma.moment.findMany({
      orderBy: [{ createdAt: "desc" }, { startTime: "asc" }],
      take: 10_000,
      include: {
        ...momentInclude,
        video: { select: { youtubeId: true } },
        collections: {
          where: { collection: { ownerId: user?.id ?? null } },
          include: { collection: { select: { id: true, title: true } } },
        },
      },
    }),
    prisma.video.findMany({ orderBy: { title: "asc" } }),
  ]);
  return {
    moments: moments.map((m) => ({
      ...toEditableHighlight(m),
      youtubeId: m.video.youtubeId,
      projects: m.collections.map((c) => ({ id: c.collection.id, title: c.collection.title })),
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    })),
    videos: videos.map((v) => ({ youtubeId: v.youtubeId, title: v.title, channelName: v.channelName, notes: v.notes })),
  };
}

/** Every tag in the library with how many moments use it, most used first — for suggestions. */
export async function listTags(): Promise<{ name: string; count: number }[]> {
  const tags = await prisma.tag.findMany({ include: { _count: { select: { moments: true } } } });
  return tags
    .map((t) => ({ name: t.name, count: t._count.moments }))
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/* ------------------------------------------------------------------ */
/* Whole library                                                       */
/* ------------------------------------------------------------------ */

const momentContent = (m: MomentWithTags): Omit<LibraryMoment, "ref"> => {
  const { title, startTime, endTime, notes, tags, source } = toEditableHighlight(m);
  return { title, startTime, endTime, notes, tags, source };
};

/** Every video (with notes and moments) and every collection, as library content. */
export async function exportLibrary(): Promise<LibraryData> {
  const user = await getCurrentUser();
  const [videos, collections] = await Promise.all([
    prisma.video.findMany({
      orderBy: { createdAt: "asc" },
      include: { moments: { orderBy: [{ startTime: "asc" }, { createdAt: "asc" }], include: momentInclude } },
    }),
    prisma.collection.findMany({
      where: { ownerId: user?.id ?? null, videoId: { not: null } },
      orderBy: { createdAt: "asc" },
      include: { video: true, items: { orderBy: { sortOrder: "asc" }, select: { momentId: true } } },
    }),
  ]);

  return {
    videos: videos.map((v) => ({
      youtubeId: v.youtubeId,
      title: v.title,
      channelName: v.channelName,
      durationSeconds: v.durationSeconds,
      notes: v.notes,
      moments: v.moments.map((m) => ({ ref: m.id, ...momentContent(m) })),
    })),
    collections: collections.map((c) => ({
      title: c.title,
      description: c.description,
      youtubeId: requireVideo(c).video.youtubeId,
      items: c.items.map((i) => i.momentId),
    })),
  };
}

/**
 * Adds a library to this one, all-or-nothing. Collections already here (same
 * video, title, description and moments) are skipped; a moment shared by
 * several imported collections stays shared. Moments in no collection are added
 * only if their video doesn't already have an identical one.
 */
export async function importLibrary(data: LibraryData): Promise<LibraryImportResult> {
  const user = await getCurrentUser();
  const ownerId = user?.id ?? null;

  const existing = await prisma.collection.findMany({
    where: { ownerId, videoId: { not: null } },
    include: { video: true, items: { orderBy: { sortOrder: "asc" }, include: { moment: { include: momentInclude } } } },
  });
  const seen = new Set(
    existing.map((c) =>
      collectionFingerprint({
        youtubeId: requireVideo(c).video.youtubeId,
        title: c.title,
        description: c.description,
        moments: c.items.map((i) => toEditableHighlight(i.moment)),
      }),
    ),
  );

  const momentByRef = new Map<string, { youtubeId: string; moment: LibraryMoment }>();
  for (const v of data.videos) for (const m of v.moments) momentByRef.set(m.ref, { youtubeId: v.youtubeId, moment: m });

  let imported = 0;
  let skipped = 0;

  await prisma.$transaction(
    async (tx) => {
      const videoIds = new Map<string, string>();
      for (const v of data.videos) videoIds.set(v.youtubeId, (await findOrCreateVideo(tx, v)).id);

      const createdMoments = new Map<string, string>(); // ref → new moment id
      const momentFor = async (ref: string) => {
        const done = createdMoments.get(ref);
        if (done) return done;
        const { youtubeId, moment } = momentByRef.get(ref)!;
        const created = await createMoment(tx, videoIds.get(youtubeId)!, moment);
        createdMoments.set(ref, created.id);
        return created.id;
      };

      for (const c of data.collections) {
        const fingerprint = collectionFingerprint({
          youtubeId: c.youtubeId,
          title: c.title,
          description: c.description,
          moments: c.items.map((ref) => momentByRef.get(ref)!.moment),
        });
        if (seen.has(fingerprint)) {
          skipped++;
          continue;
        }
        seen.add(fingerprint); // also skips duplicates within the file
        const collection = await tx.collection.create({
          data: {
            id: secureToken(),
            shareId: secureToken(),
            ownerId,
            title: c.title,
            description: c.description,
            videoId: videoIds.get(c.youtubeId)!,
          },
        });
        for (const [sortOrder, ref] of c.items.entries()) {
          await tx.collectionItem.create({
            data: { collectionId: collection.id, momentId: await momentFor(ref), sortOrder },
          });
        }
        imported++;
      }

      // Moments that no collection in the file refers to.
      const referenced = new Set(data.collections.flatMap((c) => c.items));
      for (const v of data.videos) {
        const loose = v.moments.filter((m) => !referenced.has(m.ref));
        if (!loose.length) continue;
        const videoId = videoIds.get(v.youtubeId)!;
        const have = new Set(
          (await tx.moment.findMany({ where: { videoId }, include: momentInclude })).map((m) =>
            momentFingerprint(toEditableHighlight(m)),
          ),
        );
        for (const m of loose) {
          const fingerprint = momentFingerprint(m);
          if (have.has(fingerprint)) continue;
          have.add(fingerprint);
          await createMoment(tx, videoId, m);
        }
      }
    },
    { timeout: 120_000 },
  );

  return { imported, skipped };
}
