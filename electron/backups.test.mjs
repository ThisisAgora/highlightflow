import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import backups from "./backups.cjs";

let dir;
let database;
let backupDir;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "hf-backups-"));
  database = path.join(dir, "highlights.db");
  backupDir = path.join(dir, "backups");
});

afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const day = (d) => new Date(2026, 10, d, 9, 0, 0);
const list = () => fs.readdirSync(backupDir).sort();

describe("createDailyBackup", () => {
  it("does nothing before the first database exists", () => {
    expect(backups.createDailyBackup({ database, backupDir, now: day(1) })).toBeNull();
    expect(fs.existsSync(backupDir)).toBe(false);
  });

  it("copies the database once per day, overwriting that day's copy", () => {
    fs.writeFileSync(database, "v1");
    backups.createDailyBackup({ database, backupDir, now: day(1) });
    fs.writeFileSync(database, "v2");
    backups.createDailyBackup({ database, backupDir, now: day(1) });

    expect(list()).toEqual(["highlights-daily-2026-11-01.db"]);
    expect(fs.readFileSync(path.join(backupDir, "highlights-daily-2026-11-01.db"), "utf8")).toBe("v2");
  });

  it("copies a crash journal along with the database", () => {
    fs.writeFileSync(database, "db");
    fs.writeFileSync(`${database}-journal`, "journal");
    backups.createDailyBackup({ database, backupDir, now: day(1) });
    expect(list()).toEqual(["highlights-daily-2026-11-01.db", "highlights-daily-2026-11-01.db-journal"]);
  });
});

describe("pruneBackups", () => {
  it("keeps the newest 7 daily, 5 pre-migration and every manual backup", () => {
    fs.mkdirSync(backupDir);
    for (let d = 1; d <= 10; d++) {
      fs.writeFileSync(path.join(backupDir, backups.dailyBackupName(day(d))), "x");
      fs.writeFileSync(path.join(backupDir, `highlights-premigration-${backups.timeStamp(day(d))}.db`), "x");
      fs.writeFileSync(path.join(backupDir, `highlights-manual-${backups.timeStamp(day(d))}.db`), "x");
    }
    fs.writeFileSync(path.join(backupDir, "highlights-daily-2026-11-01.db-journal"), "j");
    fs.writeFileSync(path.join(backupDir, "notes.txt"), "not a backup");

    const removed = backups.pruneBackups(backupDir);

    const names = list();
    expect(names.filter((n) => n.startsWith("highlights-daily-"))).toEqual(
      [4, 5, 6, 7, 8, 9, 10].map((d) => backups.dailyBackupName(day(d))),
    );
    expect(names.filter((n) => n.startsWith("highlights-premigration-"))).toHaveLength(5);
    expect(names.filter((n) => n.startsWith("highlights-manual-"))).toHaveLength(10);
    expect(names).toContain("notes.txt");
    expect(removed).toContain("highlights-daily-2026-11-01.db-journal");
  });

  it("copes with a missing folder", () => {
    expect(backups.pruneBackups(backupDir)).toEqual([]);
  });
});

describe("restoreDatabase", () => {
  it("saves the current library first, then replaces it", () => {
    fs.writeFileSync(database, "current");
    fs.writeFileSync(`${database}-journal`, "stale journal");
    fs.mkdirSync(backupDir);
    const backupFile = path.join(backupDir, "highlights-daily-2026-11-01.db");
    fs.writeFileSync(backupFile, "old");

    const safety = backups.restoreDatabase({ database, backupFile, backupDir, now: day(2) });

    expect(fs.readFileSync(database, "utf8")).toBe("old");
    // The live journal belonged to the replaced database and must not be replayed onto the backup.
    expect(fs.existsSync(`${database}-journal`)).toBe(false);
    expect(path.basename(safety)).toBe("highlights-before-restore-2026-11-02_090000.db");
    expect(fs.readFileSync(safety, "utf8")).toBe("current");
    expect(fs.readFileSync(`${safety}-journal`, "utf8")).toBe("stale journal");
  });

  it("never overwrites an earlier safety copy", () => {
    fs.writeFileSync(database, "a");
    fs.mkdirSync(backupDir);
    const backupFile = path.join(backupDir, "b.db");
    fs.writeFileSync(backupFile, "b");
    const first = backups.restoreDatabase({ database, backupFile, backupDir, now: day(2) });
    const second = backups.restoreDatabase({ database, backupFile, backupDir, now: day(2) });
    expect(second).not.toBe(first);
    expect(path.basename(second)).toBe("highlights-before-restore-2026-11-02_090000-2.db");
  });

  it("refuses to restore the live database onto itself or an empty file", () => {
    fs.writeFileSync(database, "a");
    expect(() => backups.restoreDatabase({ database, backupFile: database, backupDir })).toThrow(/live library/);
    const empty = path.join(dir, "empty.db");
    fs.writeFileSync(empty, "");
    expect(() => backups.restoreDatabase({ database, backupFile: empty, backupDir })).toThrow(/missing or empty/);
    expect(fs.readFileSync(database, "utf8")).toBe("a");
  });
});
