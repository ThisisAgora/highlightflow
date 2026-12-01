import { z } from "zod";
import { formatTime } from "@/lib/time";
import { highlightInputSchema } from "@/lib/validators";
import type { EditableHighlight } from "@/types";

/**
 * Portable `.highlights.json` file: everything needed to recreate a project
 * on another machine. Contains metadata and timestamps only — never media.
 */
export const EXPORT_FORMAT = "highlightflow";
export const EXPORT_VERSION = 1;

/** One project's content — shared by project files and library files. */
export const exportedProjectFields = {
  video: z.object({
    youtubeId: z.string().regex(/^[A-Za-z0-9_-]{11}$/, "Invalid YouTube video id"),
    title: z.string().max(200).nullish(),
    channelName: z.string().max(200).nullish(),
    durationSeconds: z.number().int().positive().nullish(),
  }),
  project: z.object({ title: z.string().trim().min(1).max(200) }),
  highlights: z.array(highlightInputSchema).max(500),
};

export const exportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(EXPORT_VERSION),
  exportedAt: z.string().optional(),
  ...exportedProjectFields,
});

/** What's needed to recreate one project (an ExportFile without its header). */
export type ExportedProject = Pick<ExportFile, "video" | "project" | "highlights">;

export type ExportFile = z.infer<typeof exportFileSchema>;

export interface ExportSource {
  title: string;
  youtubeId: string;
  videoTitle: string | null;
  channelName: string | null;
  durationSeconds: number | null;
  highlights: EditableHighlight[];
}

export function buildExportFile(source: ExportSource): ExportFile {
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    ...buildExportedProject(source),
  };
}

export function buildExportedProject(source: ExportSource): ExportedProject {
  return {
    video: {
      youtubeId: source.youtubeId,
      title: source.videoTitle,
      channelName: source.channelName,
      durationSeconds: source.durationSeconds,
    },
    project: { title: source.title },
    highlights: source.highlights.map(({ title, startTime, endTime, notes, tags, source: origin }) => ({
      title,
      startTime,
      endTime,
      notes,
      tags,
      source: origin,
    })),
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
    lines.push(
      `${i + 1}. ${h.title} — ${formatTime(h.startTime)}–${formatTime(h.endTime)}  https://youtu.be/${source.youtubeId}?t=${h.startTime}`,
    );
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
