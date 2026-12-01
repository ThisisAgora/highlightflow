import { z } from "zod";

const MAX_SECONDS = 60 * 60 * 24; // 24h — longer than any YouTube video we expect.

export const highlightIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, "Invalid highlight id");

const highlightFields = {
  title: z.string().trim().min(1, "Title is required").max(200),
  startTime: z.number().int().min(0).max(MAX_SECONDS),
  endTime: z.number().int().min(1).max(MAX_SECONDS),
  notes: z.string().max(10_000),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  source: z.enum(["manual", "ai"]),
};

const timeOrder = (h: { startTime?: number; endTime?: number }) =>
  h.startTime === undefined || h.endTime === undefined || h.endTime > h.startTime;
const timeOrderMessage = { message: "End time must be after start time", path: ["endTime"] };

export const highlightInputSchema = z
  .object({
    id: highlightIdSchema.optional(),
    title: highlightFields.title,
    startTime: highlightFields.startTime,
    endTime: highlightFields.endTime,
    notes: highlightFields.notes.default(""),
    tags: highlightFields.tags.default([]),
    source: highlightFields.source.default("manual"),
  })
  .refine(timeOrder, timeOrderMessage);

export const highlightPatchSchema = z
  .object({
    title: highlightFields.title,
    startTime: highlightFields.startTime,
    endTime: highlightFields.endTime,
    notes: highlightFields.notes,
    tags: highlightFields.tags,
  })
  .partial()
  .refine(timeOrder, timeOrderMessage);

export const createProjectSchema = z.object({
  url: z.string().trim().min(1, "Paste a YouTube URL").max(2048),
});

const projectTitle = z.string().trim().min(1).max(200);
const duration = z.number().int().positive().max(MAX_SECONDS);

export const updateProjectSchema = z.object({
  title: projectTitle.optional(),
  durationSeconds: duration.optional(),
});

/** Full-document save used by the editor's autosave. */
export const saveProjectSchema = z.object({
  title: projectTitle.optional(),
  durationSeconds: duration.optional(),
  highlights: z.array(highlightInputSchema).max(500),
  /**
   * The project's `updatedAt` when this editor last loaded or saved it. If the
   * project has changed since (another window saved), the save is refused with
   * 409 instead of overwriting. Omit to overwrite deliberately.
   */
  expectedUpdatedAt: z.string().datetime().optional(),
});

export const reorderSchema = z.object({
  ids: z.array(highlightIdSchema).max(500),
});

export type HighlightInput = z.infer<typeof highlightInputSchema>;
export type HighlightPatch = z.infer<typeof highlightPatchSchema>;
export type SaveProjectInput = z.infer<typeof saveProjectSchema>;
