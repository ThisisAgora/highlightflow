import { z } from "zod";
import { clipEnd, formatTime } from "@/lib/time";
import { highlightInputSchema, type HighlightInput } from "@/lib/validators";
import type { EditableHighlight } from "@/types";

/**
 * Portable `.highlights.json` file: everything needed to recreate one project
 * (a collection of moments on one video) on another machine. Metadata and
 * timestamps only — never media.
 *
 *   v1  { video, project: { title }, highlights[] }            (whole seconds, always an end)
 *   v2  { video (+ notes), collection: { title, description }, moments[] }
 *       (tenths of a second; endTime null = bookmark)
 *
 * Exports are always v2. Imports accept both: parseExportFile() converts v1.
 */
export const EXPORT_FORMAT = "highlightflow";
export const EXPORT_VERSION = 2;

export const youtubeIdSchema = z.string().regex(/^[A-Za-z0-9_-]{11}$/, "Invalid YouTube video id");

const videoMeta = {
  youtubeId: youtubeIdSchema,
  title: z.string().max(200).nullish(),
  channelName: z.string().max(200).nullish(),
  durationSeconds: z.number().int().positive().nullish(),
};

export const exportedVideoSchema = z.object({ ...videoMeta, notes: z.string().max(50_000).default("") });

const collectionTitle = z.string().trim().min(1).max(200);
const collectionDescription = z.string().max(10_000).default("");

/** v1 project content — also used inside v1 library files. */
export const exportedProjectV1 = z.object({
  video: z.object(videoMeta),
  project: z.object({ title: collectionTitle }),
  highlights: z.array(highlightInputSchema).max(500),
});

const exportFileV1Schema = exportedProjectV1.extend({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(1),
  exportedAt: z.string().optional(),
});

export const exportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(EXPORT_VERSION),
  exportedAt: z.string().optional(),
  video: exportedVideoSchema,
  collection: z.object({ title: collectionTitle, description: collectionDescription }),
  moments: z.array(highlightInputSchema).max(500),
});

export type ExportFile = z.infer<typeof exportFileSchema>;

/** What's needed to recreate one project, whichever version the file was. */
export interface ExportedProject {
  video: z.infer<typeof exportedVideoSchema>;
  collection: { title: string; description: string };
  moments: HighlightInput[];
}

export function projectFromV1(p: z.infer<typeof exportedProjectV1>): ExportedProject {
  return {
    video: { ...p.video, notes: "" },
    collection: { title: p.project.title, description: "" },
    moments: p.highlights,
  };
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function describeImportIssue(error: z.ZodError, what: string): string {
  const issue = error.issues[0];
  const where = issue?.path.length ? ` (${issue.path.join(".")})` : "";
  return `This ${what} is damaged or from a newer version${where}: ${issue?.message ?? "invalid"}`;
}

/** Validates a `.highlights.json` file of any supported version. */
export function parseExportFile(json: unknown): ParseResult<ExportedProject> {
  const header = json as { format?: unknown; version?: unknown } | null;
  if (typeof json !== "object" || json === null || header?.format !== EXPORT_FORMAT) {
    return { ok: false, error: "That file isn't a HighlightFlow export." };
  }
  if (header.version === 1) {
    const v1 = exportFileV1Schema.safeParse(json);
    return v1.success
      ? { ok: true, value: projectFromV1(v1.data) }
      : { ok: false, error: describeImportIssue(v1.error, "highlights file") };
  }
  const v2 = exportFileSchema.safeParse(json);
  if (!v2.success) return { ok: false, error: describeImportIssue(v2.error, "highlights file") };
  const { video, collection, moments } = v2.data;
  return { ok: true, value: { video, collection, moments } };
}

export interface ExportSource {
  title: string;
  description?: string;
  youtubeId: string;
  videoTitle: string | null;
  channelName: string | null;
  durationSeconds: number | null;
  videoNotes?: string;
  highlights: EditableHighlight[];
}

/** One project as portable content (no database ids). */
export function buildExportedProject(source: ExportSource): ExportedProject {
  return {
    video: {
      youtubeId: source.youtubeId,
      title: source.videoTitle,
      channelName: source.channelName,
      durationSeconds: source.durationSeconds,
      notes: source.videoNotes ?? "",
    },
    collection: { title: source.title, description: source.description ?? "" },
    moments: source.highlights.map(({ title, startTime, endTime, notes, tags, source: origin }) => ({
      title,
      startTime,
      endTime,
      notes,
      tags,
      source: origin,
    })),
  };
}

export function buildExportFile(source: ExportSource): ExportFile {
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    ...buildExportedProject(source),
  };
}

export function exportFileName(title: string) {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "highlights"}.highlights.json`;
}

/** Plain-text list with clickable YouTube links — for people without the app. */
export function formatTimestampList(source: Pick<ExportSource, "title" | "youtubeId" | "highlights">) {
  const lines = [source.title, `https://www.youtube.com/watch?v=${source.youtubeId}`, ""];
  source.highlights.forEach((h, i) => {
    const range = h.endTime === null ? formatTime(h.startTime) : `${formatTime(h.startTime)}–${formatTime(clipEnd(h))}`;
    lines.push(`${i + 1}. ${h.title} — ${range}  https://youtu.be/${source.youtubeId}?t=${Math.floor(h.startTime)}`);
    if (h.notes) lines.push(`   ${h.notes.replace(/\n+/g, " ")}`);
  });
  return lines.join("\n");
}

/** Triggers a browser/Electron download of `content`. */
export function downloadTextFile(fileName: string, content: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
