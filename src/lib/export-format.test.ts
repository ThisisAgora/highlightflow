import { describe, expect, it } from "vitest";
import { splitStatements } from "@/server/desktop-migrations";
import { buildExportFile, exportFileName, exportFileSchema, formatTimestampList, parseExportFile } from "./export-format";

const source = {
  title: "Big Buck Bunny",
  description: "Best bits",
  youtubeId: "aqz-KE-bpKQ",
  videoTitle: "Big Buck Bunny 60fps 4K",
  channelName: "Blender",
  durationSeconds: 635,
  videoNotes: "A short film.",
  highlights: [
    { id: "a", title: "Intro", startTime: 45.3, endTime: 80, notes: "Meadow", tags: ["intro"], source: "manual" as const },
    { id: "b", title: "Finale", startTime: 560, endTime: 575, notes: "", tags: [], source: "ai" as const },
    { id: "c", title: "Look here", startTime: 600.5, endTime: null, notes: "", tags: [], source: "manual" as const },
  ],
};

describe("export format v2", () => {
  it("round-trips without ids, keeping tenths, bookmarks, notes and description", () => {
    const parsed = parseExportFile(JSON.parse(JSON.stringify(buildExportFile(source))));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const { video, collection, moments } = parsed.value;
    expect(video).toMatchObject({ youtubeId: "aqz-KE-bpKQ", notes: "A short film." });
    expect(collection).toEqual({ title: "Big Buck Bunny", description: "Best bits" });
    expect(moments).toHaveLength(3);
    expect(moments[0]).not.toHaveProperty("id");
    expect(moments[0]?.startTime).toBe(45.3);
    expect(moments[1]?.source).toBe("ai");
    expect(moments[2]?.endTime).toBeNull();
  });

  it("rejects foreign or broken files", () => {
    expect(parseExportFile({ format: "other" })).toMatchObject({ ok: false });
    expect(parseExportFile(null)).toMatchObject({ ok: false });
    const bad = buildExportFile(source);
    bad.moments[0]!.endTime = 10;
    expect(exportFileSchema.safeParse(bad).success).toBe(false);
    expect(parseExportFile({ ...buildExportFile(source), version: 3 })).toMatchObject({ ok: false });
  });

  it("rounds times to a tenth of a second", () => {
    const file = buildExportFile(source);
    file.moments[0]!.startTime = 45.26;
    expect(exportFileSchema.parse(file).moments[0]?.startTime).toBe(45.3);
  });

  it("builds file names and timestamp lists", () => {
    expect(exportFileName("Big Buck Bunny: 4K!")).toBe("big-buck-bunny-4k.highlights.json");
    const list = formatTimestampList(source);
    expect(list).toContain("1. Intro — 0:45–1:20  https://youtu.be/aqz-KE-bpKQ?t=45");
    expect(list).toContain("   Meadow");
    expect(list).toContain("3. Look here — 10:00  https://youtu.be/aqz-KE-bpKQ?t=600");
  });
});

describe("export format v1 (Phase 1 and earlier)", () => {
  const v1 = {
    format: "highlightflow",
    version: 1,
    exportedAt: "2026-11-20T10:00:00.000Z",
    video: { youtubeId: "aqz-KE-bpKQ", title: "Big Buck Bunny 60fps 4K", channelName: "Blender", durationSeconds: 635 },
    project: { title: "Old export" },
    highlights: [{ title: "Intro", startTime: 45, endTime: 80, notes: "Meadow", tags: ["intro"], source: "manual" }],
  };

  it("still imports, converted to the new shape", () => {
    const parsed = parseExportFile(v1);
    expect(parsed).toEqual({
      ok: true,
      value: {
        video: { ...v1.video, notes: "" },
        collection: { title: "Old export", description: "" },
        moments: [{ title: "Intro", startTime: 45, endTime: 80, notes: "Meadow", tags: ["intro"], source: "manual" }],
      },
    });
  });

  it("reports a broken v1 file clearly", () => {
    const parsed = parseExportFile({ ...v1, highlights: [{ ...v1.highlights[0], endTime: 10 }] });
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toMatch(/highlights\.0\.endTime/);
  });
});

describe("splitStatements", () => {
  it("splits Prisma SQLite migrations", () => {
    const sql = `-- CreateTable\nCREATE TABLE "A" (\n  "id" TEXT\n);\n\n-- CreateIndex\nCREATE INDEX "x" ON "A"("id");\n`;
    expect(splitStatements(sql)).toEqual([`CREATE TABLE "A" (\n  "id" TEXT\n)`, `CREATE INDEX "x" ON "A"("id")`]);
  });
});
