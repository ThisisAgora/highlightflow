import { describe, expect, it } from "vitest";
import {
  LIBRARY_FORMAT,
  buildLibraryFile,
  collectionFingerprint,
  libraryFileName,
  libraryFileSchema,
  libraryFromProjects,
  parseLibraryFile,
  type LibraryData,
} from "@/lib/library-format";

const moment = (ref: string, title: string, startTime: number, endTime: number | null, extra = {}) => ({
  ref,
  title,
  startTime,
  endTime,
  notes: "",
  tags: [] as string[],
  source: "manual" as const,
  ...extra,
});

const library: LibraryData = {
  videos: [
    {
      youtubeId: "dQw4w9WgXcQ",
      title: "A talk",
      channelName: "Some channel",
      durationSeconds: 600,
      notes: "Video-level takeaways",
      moments: [
        moment("m1", "Anchor first", 10.5, 40, { notes: "Key idea", tags: ["negotiation", "anchoring"] }),
        moment("m2", "Silence", 100, null),
        moment("m3", "Loose bookmark", 300, null),
      ],
    },
    { youtubeId: "abcdefghijk", title: null, channelName: null, durationSeconds: null, notes: "", moments: [moment("m4", "Other", 5, 9)] },
  ],
  collections: [
    { title: "Negotiation", description: "", youtubeId: "dQw4w9WgXcQ", items: ["m1", "m2"] },
    { title: "Just anchoring", description: "Shares m1", youtubeId: "dQw4w9WgXcQ", items: ["m1"] },
    { title: "Other video", description: "", youtubeId: "abcdefghijk", items: ["m4"] },
  ],
};

describe("library file v2", () => {
  it("round-trips through JSON with shared moments, bookmarks, tenths and notes intact", () => {
    const file = buildLibraryFile(library, new Date("2026-12-01T10:00:00Z"));
    const parsed = parseLibraryFile(JSON.parse(JSON.stringify(file)));
    expect(parsed).toEqual({ ok: true, value: library });
    expect(file.exportedAt).toBe("2026-12-01T10:00:00.000Z");
    expect(file.format).toBe(LIBRARY_FORMAT);
  });

  it("accepts an empty library", () => {
    expect(parseLibraryFile(buildLibraryFile({ videos: [], collections: [] }))).toEqual({
      ok: true,
      value: { videos: [], collections: [] },
    });
  });

  it("rejects broken references", () => {
    const file = buildLibraryFile(library);
    const check = (mutate: (f: typeof file) => void, message: RegExp) => {
      const copy = structuredClone(file);
      mutate(copy);
      const result = libraryFileSchema.safeParse(copy);
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.issues.map((i) => i.message).join("\n")).toMatch(message);
    };
    check((f) => f.collections[0]!.items.push("nope"), /Unknown moment/);
    check((f) => f.collections[0]!.items.push("m4"), /different video/);
    check((f) => f.collections[0]!.items.push("m1"), /listed twice/);
    check((f) => f.videos[1]!.moments.push(moment("m1", "Dup", 1, 2)), /Duplicate moment ref/);
    check((f) => f.videos.push({ ...f.videos[1]!, moments: [] }), /Video listed twice/);
    check((f) => (f.videos[0]!.moments[0]!.endTime = 1), /End time must be after start time/);
  });

  it("rejects other formats and newer versions", () => {
    const file = buildLibraryFile(library);
    expect(parseLibraryFile({ ...file, format: "highlightflow" })).toMatchObject({ ok: false });
    expect(parseLibraryFile({ ...file, version: 3 })).toMatchObject({ ok: false });
  });
});

describe("library file v1 (Phase 1)", () => {
  const v1 = {
    format: LIBRARY_FORMAT,
    version: 1,
    projects: [
      {
        video: { youtubeId: "dQw4w9WgXcQ", title: "A talk", channelName: null, durationSeconds: 600 },
        project: { title: "First" },
        highlights: [{ title: "Anchor", startTime: 10, endTime: 40, notes: "n", tags: ["x"], source: "manual" }],
      },
      {
        video: { youtubeId: "dQw4w9WgXcQ", title: "A talk", channelName: "Chan", durationSeconds: 600 },
        project: { title: "Second" },
        highlights: [{ title: "Later", startTime: 50, endTime: 60, notes: "", tags: [], source: "ai" }],
      },
    ],
  };

  it("converts projects on the same video into one video with two collections", () => {
    const parsed = parseLibraryFile(v1);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.videos).toHaveLength(1);
    expect(parsed.value.videos[0]).toMatchObject({ youtubeId: "dQw4w9WgXcQ", channelName: "Chan", notes: "" });
    expect(parsed.value.videos[0]!.moments.map((m) => m.title)).toEqual(["Anchor", "Later"]);
    expect(parsed.value.collections.map((c) => [c.title, c.items.length])).toEqual([
      ["First", 1],
      ["Second", 1],
    ]);
    // Converted data is valid v2.
    expect(libraryFileSchema.safeParse(buildLibraryFile(parsed.value)).success).toBe(true);
  });
});

describe("libraryFromProjects", () => {
  it("gives every moment a unique ref", () => {
    const data = libraryFromProjects([
      {
        video: { youtubeId: "dQw4w9WgXcQ", notes: "" },
        collection: { title: "A", description: "" },
        moments: [{ title: "x", startTime: 1, endTime: null, notes: "", tags: [], source: "manual" }],
      },
    ]);
    expect(data.collections[0]!.items).toEqual([data.videos[0]!.moments[0]!.ref]);
  });
});

describe("collectionFingerprint", () => {
  const base = {
    youtubeId: "dQw4w9WgXcQ",
    title: "Negotiation",
    description: "",
    moments: [{ title: "Anchor", startTime: 10, endTime: 40, notes: "n", tags: ["b", "a"] }],
  };

  it("ignores tag order", () => {
    expect(collectionFingerprint(base)).toBe(
      collectionFingerprint({ ...base, moments: [{ ...base.moments[0]!, tags: ["a", "b"] }] }),
    );
  });

  it("changes when content changes", () => {
    const fp = collectionFingerprint(base);
    expect(collectionFingerprint({ ...base, description: "x" })).not.toBe(fp);
    expect(collectionFingerprint({ ...base, moments: [{ ...base.moments[0]!, endTime: null }] })).not.toBe(fp);
    expect(collectionFingerprint({ ...base, moments: [{ ...base.moments[0]!, startTime: 10.1 }] })).not.toBe(fp);
  });
});

describe("libraryFileName", () => {
  it("uses the local date", () => {
    expect(libraryFileName(new Date(2026, 11, 1, 9, 30))).toBe("highlightflow-library-2026-12-01.json");
  });
});
