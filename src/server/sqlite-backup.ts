import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";

/**
 * Backups written while the server has the database open. Uses SQLite's
 * `VACUUM INTO`, which produces a consistent single-file copy even mid-session.
 * Names must match electron/backups.cjs so pruning and restore see them.
 */
export type ServerBackupKind = "manual" | "premigration";

const pad = (n: number) => String(n).padStart(2, "0");

/** Local date and time, e.g. 2026-12-01_142530 (same as timeStamp in electron/backups.cjs). */
export function backupTimeStamp(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function backupFileName(kind: ServerBackupKind, date: Date, attempt = 1): string {
  const suffix = attempt > 1 ? `-${attempt}` : "";
  return `highlights-${kind}-${backupTimeStamp(date)}${suffix}.db`;
}

/** The desktop shell sets this; plain `npm run dev` in a browser has no backups. */
export function backupDir(): string | null {
  return process.env.HIGHLIGHTFLOW_BACKUP_DIR || null;
}

/** Writes a backup into the backup folder and returns its full path. */
export async function backupDatabase(client: PrismaClient, kind: ServerBackupKind, now = new Date()): Promise<string> {
  const dir = backupDir();
  if (!dir) throw new Error("No backup folder is configured (HIGHLIGHTFLOW_BACKUP_DIR).");
  await mkdir(dir, { recursive: true });

  let file = path.join(dir, backupFileName(kind, now));
  for (let attempt = 2; existsSync(file); attempt++) file = path.join(dir, backupFileName(kind, now, attempt));

  // VACUUM INTO takes a literal file name; escape single quotes for SQL.
  await client.$executeRawUnsafe(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  return file;
}
