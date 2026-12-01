import { describe, expect, it } from "vitest";
import { splitStatements } from "@/server/desktop-migrations";
import { buildExportFile, exportFileName, exportFileSchema, formatTimestampList } from "./export-format";

const source = {
  title: "Big Buck Bunny",
  youtubeId: "aqz-KE-bpKQ",
  videoTitle: "Big Buck Bunny 60fps 4K",
  channelName: "Blender",
  durationSeconds: 635,
  highlights: [
    { id: "a", title: "Intro", startTime: 45, endTime: 80, notes: "Meadow", tags: ["intro"], source: "manual" as const },
    { id: "b", title: "Finale", startTime: 560, endTime: 575, notes: "", tags: [], source: "ai" as const },
  ],
};

describe("export format", () => {
  it("round-trips through the schema without ids", () => {
    const file = JSON.parse(JSON.stringify(buildExportFile(source)));
    const parsed = exportFileSchema.parse(file);
    expect(parsed.video.youtubeId).toBe("aqz-KE-bpKQ");
    expect(parsed.highlights).toHaveLength(2);
    expect(parsed.highlights[0]).not.toHaveProperty("id");
    expect(parsed.highlights[1]?.source).toBe("ai");
  });

  it("rejects foreign or broken files", () => {
    expect(exportFileSchema.safeParse({ format: "other" }).success).toBe(false);
    const bad = buildExportFile(source);
    bad.highlights[0]!.endTime = 10;
    expect(exportFileSchema.safeParse(bad).success).toBe(false);
  });

  it("builds file names and timestamp lists", () => {
    expect(exportFileName("Big Buck Bunny: 4K!")).toBe("big-buck-bunny-4k.highlights.json");
    const list = formatTimestampList(source);
    expect(list).toContain("1. Intro — 0:45–1:20  https://youtu.be/aqz-KE-bpKQ?t=45");
    expect(list).toContain("   Meadow");
  });
});

describe("splitStatements", () => {
  it("splits Prisma SQLite migrations", () => {
    const sql = `-- CreateTable\nCREATE TABLE "A" (\n  "id" TEXT\n);\n\n-- CreateIndex\nCREATE INDEX "x" ON "A"("id");\n`;
    expect(splitStatements(sql)).toEqual([`CREATE TABLE "A" (\n  "id" TEXT\n)`, `CREATE INDEX "x" ON "A"("id")`]);
  });
});
