import { z } from "zod";
import {
  describeImportIssue,
  exportedProjectV1,
  exportedVideoSchema,
  youtubeIdSchema,
  type ExportedProject,
  type ParseResult,
} from "@/lib/export-format";
import { highlightInputObject, timeOrder, timeOrderMessage, type HighlightInput } from "@/lib/validators";

/**
 * Whole-library backup file (`highlightflow-library-YYYY-MM-DD.json`): every
 * video with its notes and moments, and every collection as an ordered list of
 * moment references — so a moment shared by two collections stays shared.
 *
 *   v1  { projects: [{ video, project, highlights }] }   (Phase 1)
 *   v2  { videos: [{ ...video, notes, moments: [{ ref, ... }] }],
 *         collections: [{ title, description, youtubeId, items: [ref] }] }
 *
 * Exports are always v2; parseLibraryFile() also accepts v1.
 */
export const LIBRARY_FORMAT = "highlightflow-library";
export const LIBRARY_VERSION = 2;

const refSchema = z.string().min(1).max(100);

const libraryMomentSchema = highlightInputObject
  .omit({ id: true })
  .extend({ ref: refSchema })
  .refine(timeOrder, timeOrderMessage);

const libraryVideoSchema = exportedVideoSchema.extend({
  moments: z.array(libraryMomentSchema).max(5_000),
});

const libraryCollectionSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(10_000).default(""),
  /** The video the collection is edited against; every item must be one of its moments. */
  youtubeId: youtubeIdSchema,
  items: z.array(refSchema).max(500),
});

export const libraryFileSchema = z
  .object({
    format: z.literal(LIBRARY_FORMAT),
    version: z.literal(LIBRARY_VERSION),
    exportedAt: z.string().optional(),
    videos: z.array(libraryVideoSchema).max(10_000),
    collections: z.array(libraryCollectionSchema).max(10_000),
  })
  .superRefine((file, ctx) => {
    const videoOf = new Map<string, string>();
    const seenVideos = new Set<string>();
    file.videos.forEach((video, v) => {
      if (seenVideos.has(video.youtubeId)) {
        ctx.addIssue({ code: "custom", path: ["videos", v, "youtubeId"], message: "Video listed twice" });
      }
      seenVideos.add(video.youtubeId);
      video.moments.forEach((m, i) => {
        if (videoOf.has(m.ref)) {
          ctx.addIssue({ code: "custom", path: ["videos", v, "moments", i, "ref"], message: `Duplicate moment ref “${m.ref}”` });
        }
        videoOf.set(m.ref, video.youtubeId);
      });
    });
    file.collections.forEach((c, ci) => {
      c.items.forEach((ref, i) => {
        const owner = videoOf.get(ref);
        if (!owner) {
          ctx.addIssue({ code: "custom", path: ["collections", ci, "items", i], message: `Unknown moment “${ref}”` });
        } else if (owner !== c.youtubeId) {
          ctx.addIssue({ code: "custom", path: ["collections", ci, "items", i], message: "Moment belongs to a different video" });
        }
      });
      if (new Set(c.items).size !== c.items.length) {
        ctx.addIssue({ code: "custom", path: ["collections", ci, "items"], message: "A moment is listed twice" });
      }
    });
  });

export type LibraryFile = z.infer<typeof libraryFileSchema>;
export type LibraryMoment = HighlightInput & { ref: string };
export type LibraryVideo = LibraryFile["videos"][number];
export type LibraryCollection = LibraryFile["collections"][number];

/** A library as plain content, whichever version the file was. */
export interface LibraryData {
  videos: LibraryVideo[];
  collections: LibraryCollection[];
}

const libraryFileV1Schema = z.object({
  format: z.literal(LIBRARY_FORMAT),
  version: z.literal(1),
  exportedAt: z.string().optional(),
  projects: z.array(exportedProjectV1).max(10_000),
});

/** Converts per-project content (v1 library, or project files) into library form. */
export function libraryFromProjects(projects: readonly ExportedProject[]): LibraryData {
  const videos = new Map<string, LibraryVideo>();
  const collections: LibraryCollection[] = [];
  projects.forEach((p, pi) => {
    let video = videos.get(p.video.youtubeId);
    if (!video) {
      video = { ...p.video, moments: [] };
      videos.set(p.video.youtubeId, video);
    } else {
      video.title ??= p.video.title;
      video.channelName ??= p.video.channelName;
      video.durationSeconds ??= p.video.durationSeconds;
      if (!video.notes) video.notes = p.video.notes;
    }
    const items = p.moments.map((m, mi) => {
      const ref = `p${pi + 1}-m${mi + 1}`;
      const { title, startTime, endTime, notes, tags, source } = m;
      video.moments.push({ ref, title, startTime, endTime, notes, tags, source });
      return ref;
    });
    collections.push({ ...p.collection, youtubeId: p.video.youtubeId, items });
  });
  return { videos: [...videos.values()], collections };
}

export function parseLibraryFile(json: unknown): ParseResult<LibraryData> {
  const header = json as { format?: unknown; version?: unknown } | null;
  if (typeof json !== "object" || json === null || header?.format !== LIBRARY_FORMAT) {
    return { ok: false, error: "That file isn't a HighlightFlow library backup." };
  }
  if (header.version === 1) {
    const v1 = libraryFileV1Schema.safeParse(json);
    if (!v1.success) return { ok: false, error: describeImportIssue(v1.error, "library file") };
    return {
      ok: true,
      value: libraryFromProjects(
        v1.data.projects.map((p) => ({
          video: { ...p.video, notes: "" },
          collection: { title: p.project.title, description: "" },
          moments: p.highlights,
        })),
      ),
    };
  }
  const v2 = libraryFileSchema.safeParse(json);
  if (!v2.success) return { ok: false, error: describeImportIssue(v2.error, "library file") };
  return { ok: true, value: { videos: v2.data.videos, collections: v2.data.collections } };
}

export function buildLibraryFile(data: LibraryData, now = new Date()): LibraryFile {
  return {
    format: LIBRARY_FORMAT,
    version: LIBRARY_VERSION,
    exportedAt: now.toISOString(),
    videos: data.videos,
    collections: data.collections,
  };
}

export function libraryFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `highlightflow-library-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

type MomentContent = Pick<HighlightInput, "title" | "startTime" | "endTime" | "notes" | "tags">;

/** Identifies a moment by its content (title, times, notes, tags). */
export function momentFingerprint(m: MomentContent): string {
  return JSON.stringify([m.title.trim(), m.startTime, m.endTime, m.notes ?? "", [...(m.tags ?? [])].sort()]);
}

/**
 * Identifies a collection by its content, so importing a library twice (or into
 * the library it came from) skips collections that are already there.
 */
export function collectionFingerprint(c: {
  youtubeId: string;
  title: string;
  description: string;
  moments: readonly MomentContent[];
}): string {
  return JSON.stringify([c.youtubeId, c.title.trim(), c.description.trim(), c.moments.map(momentFingerprint)]);
}

/** What the server reports after a library import. */
export interface LibraryImportResult {
  imported: number;
  skipped: number;
}
