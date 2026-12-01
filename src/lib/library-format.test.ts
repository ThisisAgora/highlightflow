import { describe, expect, it } from "vitest";
import type { ExportSource } from "@/lib/export-format";
import {
  LIBRARY_FORMAT,
  buildLibraryFile,
  libraryFileName,
  libraryFileSchema,
  projectFingerprint,
} from "@/lib/library-format";

const source = (overrides: Partial<ExportSource> = {}): ExportSource => ({
  title: "Negotiation talk",
  youtubeId: "dQw4w9WgXcQ",
  videoTitle: "A talk",
  channelName: "Some channel",
  durationSeconds: 600,
  highlights: [
    { id: "a", title: "Anchor first", startTime: 10, endTime: 40, notes: "Key idea", tags: ["negotiation", "anchoring"], source: "manual" },
    { id: "b", title: "Silence", startTime: 100, endTime: 130, notes: "", tags: [], source: "ai" },
  ],
  ...overrides,
});

describe("buildLibraryFile", () => {
  it("round-trips through the schema with notes, tags and order intact", () => {
    const file = buildLibraryFile([source(), source({ title: "Second", youtubeId: "abcdefghijk" })], new Date("2026-12-01T10:00:00Z"));
    const parsed = libraryFileSchema.parse(JSON.parse(JSON.stringify(file)));

    expect(parsed.format).toBe(LIBRARY_FORMAT);
    expect(parsed.exportedAt).toBe("2026-12-01T10:00:00.000Z");
    expect(parsed.projects.map((p) => p.project.title)).toEqual(["Negotiation talk", "Second"]);
    expect(parsed.projects[0]!.highlights.map((h) => h.title)).toEqual(["Anchor first", "Silence"]);
    expect(parsed.projects[0]!.highlights[0]).toMatchObject({ notes: "Key idea", tags: ["negotiation", "anchoring"] });
    // Database ids are never exported: imports always create fresh ones.
    expect(parsed.projects[0]!.highlights[0]).not.toHaveProperty("id");
  });

  it("accepts an empty library", () => {
    expect(libraryFileSchema.parse(buildLibraryFile([])).projects).toEqual([]);
  });
});

describe("libraryFileSchema", () => {
  it("rejects a single-project export and newer versions", () => {
    const file = buildLibraryFile([source()]);
    expect(libraryFileSchema.safeParse({ ...file, format: "highlightflow" }).success).toBe(false);
    expect(libraryFileSchema.safeParse({ ...file, version: 2 }).success).toBe(false);
  });

  it("rejects a highlight that ends before it starts", () => {
    const file = buildLibraryFile([source()]);
    file.projects[0]!.highlights[0]!.endTime = 5;
    expect(libraryFileSchema.safeParse(file).success).toBe(false);
  });
});

describe("projectFingerprint", () => {
  const entry = (s: ExportSource) => buildLibraryFile([s]).projects[0]!;

  it("matches the same project regardless of tag order", () => {
    const a = source();
    const b = source({ highlights: a.highlights.map((h) => ({ ...h, tags: [...h.tags].reverse() })) });
    expect(projectFingerprint(entry(a))).toBe(projectFingerprint(entry(b)));
  });

  it("differs when a note, time or title changes", () => {
    const base = projectFingerprint(entry(source()));
    const changed = (patch: Partial<ExportSource["highlights"][number]>) =>
      projectFingerprint(entry(source({ highlights: [{ ...source().highlights[0]!, ...patch }, source().highlights[1]!] })));
    expect(changed({ notes: "Different" })).not.toBe(base);
    expect(changed({ startTime: 11 })).not.toBe(base);
    expect(projectFingerprint(entry(source({ title: "Renamed" })))).not.toBe(base);
  });
});

describe("libraryFileName", () => {
  it("uses the local date", () => {
    expect(libraryFileName(new Date(2026, 11, 1, 9, 30))).toBe("highlightflow-library-2026-12-01.json");
  });
});
