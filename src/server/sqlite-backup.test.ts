import { describe, expect, it } from "vitest";
import { backupFileName, backupTimeStamp } from "@/server/sqlite-backup";
// electron/backups.cjs prunes and restores by these names; keep them in step.
import * as backupsCjs from "../../electron/backups.cjs";

describe("backup file names", () => {
  const when = new Date(2026, 11, 1, 9, 5, 7);

  it("matches the desktop shell's time stamp", () => {
    expect(backupTimeStamp(when)).toBe("2026-12-01_090507");
    expect(backupTimeStamp(when)).toBe(backupsCjs.timeStamp(when));
  });

  it("names manual and pre-migration backups so they sort by date", () => {
    expect(backupFileName("manual", when)).toBe("highlights-manual-2026-12-01_090507.db");
    expect(backupFileName("premigration", when, 2)).toBe("highlights-premigration-2026-12-01_090507-2.db");
  });

  it("are recognised by the shell's pruning", () => {
    const names = [1, 2, 3, 4, 5, 6].map((day) => backupFileName("premigration", new Date(2026, 10, day, 12)));
    // Keeps the newest 5 pre-migration backups.
    expect(backupsCjs.backupsToPrune(names, "premigration", 5)).toEqual(["highlights-premigration-2026-11-01_120000.db"]);
  });
});
