import { z } from "zod";
import { buildExportedProject, exportedProjectFields, type ExportSource, type ExportedProject } from "@/lib/export-format";

/**
 * Whole-library backup file (`highlightflow-library-YYYY-MM-DD.json`): every
 * project with its highlights, notes and tags. For moving to a new PC or
 * recovering from a disaster in one step. Metadata and timestamps only.
 */
export const LIBRARY_FORMAT = "highlightflow-library";
export const LIBRARY_VERSION = 1;

export const libraryFileSchema = z.object({
  format: z.literal(LIBRARY_FORMAT),
  version: z.literal(LIBRARY_VERSION),
  exportedAt: z.string().optional(),
  projects: z.array(z.object(exportedProjectFields)).max(10_000),
});

export type LibraryFile = z.infer<typeof libraryFileSchema>;

export function buildLibraryFile(sources: ExportSource[], now = new Date()): LibraryFile {
  return {
    format: LIBRARY_FORMAT,
    version: LIBRARY_VERSION,
    exportedAt: now.toISOString(),
    projects: sources.map(buildExportedProject),
  };
}

export function libraryFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `highlightflow-library-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/**
 * Identifies a project by its content, so importing a library twice (or into
 * the library it came from) skips projects that are already there.
 */
export function projectFingerprint(p: ExportedProject): string {
  return JSON.stringify([
    p.video.youtubeId,
    p.project.title.trim(),
    p.highlights.map((h) => [h.title.trim(), h.startTime, h.endTime, h.notes ?? "", [...(h.tags ?? [])].sort()]),
  ]);
}

/** What the server reports after a library import. */
export interface LibraryImportResult {
  imported: number;
  skipped: number;
}
