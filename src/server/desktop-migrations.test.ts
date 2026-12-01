import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runDesktopMigrations } from "./desktop-migrations";

/**
 * Runs the real migrations, through the same runner the desktop app uses, on a
 * throwaway database filled with Phase 1 data — including awkward cases.
 */
const migrationsDir = path.join(__dirname, "..", "..", "prisma", "migrations");
const INIT = "20261105214114_init";

let dir: string;
let prisma: PrismaClient;
const env = { ...process.env };

const t = (iso: string) => new Date(iso).getTime(); // Prisma stores SQLite DateTimes as epoch ms

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "hf-migrate-"));
  process.env.DATABASE_URL = `file:${path.join(dir, "test.db").replace(/\\/g, "/")}`;
  process.env.HIGHLIGHTFLOW_BACKUP_DIR = path.join(dir, "backups");

  // 1. A Phase 1 database: only the first migration.
  const initOnly = path.join(dir, "init-only");
  mkdirSync(initOnly);
  cpSync(path.join(migrationsDir, INIT), path.join(initOnly, INIT), { recursive: true });
  await runDesktopMigrations(initOnly);

  prisma = new PrismaClient();
  const exec = (sql: string, ...args: unknown[]) => prisma.$executeRawUnsafe(sql, ...args);
  const project = (id: string, shareId: string, youtubeId: string, title: string | null, videoTitle: string | null, duration: number | null, created: string, updated: string) =>
    exec(
      `INSERT INTO "VideoProject" ("id","shareId","ownerId","youtubeId","title","videoTitle","channelName","thumbnailUrl","durationSeconds","createdAt","updatedAt") VALUES (?,?,NULL,?,?,?,'Chan',?,?,?,?)`,
      id, shareId, youtubeId, title, videoTitle, `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`, duration, t(created), t(updated),
    );
  const highlight = (id: string, projectId: string, title: string, start: number, end: number, sort: number, notes: string, tags: string, created: string) =>
    exec(
      `INSERT INTO "Highlight" ("id","projectId","title","startTime","endTime","sortOrder","notes","tags","source","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,'manual',?,?)`,
      id, projectId, title, start, end, sort, notes, tags, t(created), t(created),
    );

  // Two projects on the same video, one on another; one with an empty title.
  await project("p1", "s1", "aqz-KE-bpKQ", "Bunny best bits", "Big Buck Bunny (old title)", 635, "2026-11-01T10:00:00Z", "2026-11-02T10:00:00Z");
  await project("p2", "s2", "aqz-KE-bpKQ", "Bunny villains", "Big Buck Bunny", null, "2026-11-03T10:00:00Z", "2026-11-05T10:00:00Z");
  await project("p3", "s3", "dQw4w9WgXcQ", "  ", "Talk video", 300, "2026-11-04T10:00:00Z", "2026-11-04T11:00:00Z");

  await highlight("h1", "p1", "Intro", 45, 80, 1, "Meadow", '["intro","Setup"]', "2026-11-01T10:01:00Z");
  await highlight("h2", "p1", "Opening", 0, 10, 0, "", "[]", "2026-11-01T10:02:00Z");
  await highlight("h3", "p2", "Bullies", 120, 150, 0, "The three bullies", '["setup","villains"," "]', "2026-11-03T10:01:00Z");
  await highlight("h4", "p3", "Key point", 30, 45, 0, "", "not json", "2026-11-04T10:01:00Z");
  await highlight("h5", "p3", "Weird tags", 50, 55, 1, "", '{"a":"obj"}', "2026-11-04T10:02:00Z");

  // 2. Upgrade with every migration, as the desktop app does on launch.
  await runDesktopMigrations(migrationsDir);
});

afterAll(async () => {
  await prisma?.$disconnect();
  process.env = env;
  rmSync(dir, { recursive: true, force: true });
});

describe("library model migration", () => {
  it("backs up the Phase 1 database before migrating", () => {
    const backups = readdirSync(path.join(dir, "backups"));
    expect(backups).toHaveLength(1);
    expect(backups[0]).toMatch(/^highlights-premigration-.*\.db$/);
  });

  it("removes the old tables", async () => {
    const tables = await prisma.$queryRawUnsafe<{ name: string }[]>(`SELECT name FROM sqlite_master WHERE type='table'`);
    const names = tables.map((r) => r.name);
    expect(names).not.toContain("VideoProject");
    expect(names).not.toContain("Highlight");
  });

  it("creates one video per YouTube video, metadata from the latest project", async () => {
    const videos = await prisma.video.findMany({ orderBy: { youtubeId: "asc" } });
    expect(videos.map((v) => v.youtubeId)).toEqual(["aqz-KE-bpKQ", "dQw4w9WgXcQ"]);
    expect(videos[0]).toMatchObject({ title: "Big Buck Bunny", channelName: "Chan", durationSeconds: 635, notes: "" });
    expect(videos[0]!.createdAt.toISOString()).toBe("2026-11-01T10:00:00.000Z");
  });

  it("keeps project ids and share ids, titles and order", async () => {
    const collections = await prisma.collection.findMany({
      orderBy: { id: "asc" },
      include: { video: true, items: { orderBy: { sortOrder: "asc" } } },
    });
    expect(collections.map((c) => [c.id, c.shareId, c.title, c.video?.youtubeId])).toEqual([
      ["p1", "s1", "Bunny best bits", "aqz-KE-bpKQ"],
      ["p2", "s2", "Bunny villains", "aqz-KE-bpKQ"],
      ["p3", "s3", "Talk video", "dQw4w9WgXcQ"],
    ]);
    expect(collections[0]!.items.map((i) => i.momentId)).toEqual(["h2", "h1"]);
    expect(collections[0]!.updatedAt.toISOString()).toBe("2026-11-02T10:00:00.000Z");
  });

  it("turns highlights into moments with the same ids and times", async () => {
    const h1 = await prisma.moment.findUniqueOrThrow({ where: { id: "h1" }, include: { video: true } });
    expect(h1).toMatchObject({ title: "Intro", startTime: 45, endTime: 80, notes: "Meadow", source: "manual" });
    expect(h1.video.youtubeId).toBe("aqz-KE-bpKQ");
    expect(await prisma.moment.count()).toBe(5);
  });

  it("turns tag lists into shared, case-insensitive tags and survives bad JSON", async () => {
    const tags = await prisma.tag.findMany({ orderBy: { key: "asc" }, include: { moments: true } });
    // "Setup" (h1, first) and "setup" (h3) are one tag; first spelling wins; blank tag dropped.
    expect(tags.map((t) => [t.key, t.name, t.moments.map((m) => m.momentId).sort()])).toEqual([
      ["intro", "intro", ["h1"]],
      ["setup", "Setup", ["h1", "h3"]],
      ["villains", "villains", ["h3"]],
    ]);
    expect(await prisma.momentTag.count({ where: { momentId: { in: ["h4", "h5"] } } })).toBe(0);
  });

  it("records the migration so it never runs twice", async () => {
    await runDesktopMigrations(migrationsDir);
    expect(readdirSync(path.join(dir, "backups"))).toHaveLength(1);
    expect(existsSync(path.join(dir, "test.db"))).toBe(true);
  });
});
