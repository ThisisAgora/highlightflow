// Database backups for the desktop shell.
//
// All backups live in one folder (see dataPaths() in main.cjs) and are named
// highlights-<kind>-<stamp>.db so they sort by date:
//
//   daily          copied on launch, before the server opens the database.
//                  One per day (later launches that day overwrite it); 7 kept.
//   premigration   written by the server before it applies a schema migration
//                  (src/server/desktop-migrations.ts); 5 kept.
//   before-restore your library as it was just before "Restore from Backup…"; 5 kept.
//   manual         File → Back Up Now (written by the server); never pruned.
//
// Prisma's SQLite uses a rollback journal (<db>-journal), not WAL. A journal
// left by a crash belongs to its database file, so it is copied alongside.

const fs = require("node:fs");
const path = require("node:path");

const RETENTION = { daily: 7, premigration: 5, "before-restore": 5 };

const pad = (n) => String(n).padStart(2, "0");

/** Local calendar date, e.g. 2026-12-01. */
function dateStamp(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local date and time, e.g. 2026-12-01_142530. */
function timeStamp(d) {
  return `${dateStamp(d)}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

const backupName = (kind, stamp) => `highlights-${kind}-${stamp}.db`;
const dailyBackupName = (date) => backupName("daily", dateStamp(date));

/**
 * Names in `names` (a directory listing) that exceed the retention for `kind`,
 * newest kept first, including any journal that belongs to a pruned backup.
 */
function backupsToPrune(names, kind, keep) {
  const pattern = new RegExp(`^highlights-${kind.replace(/[^a-z-]/g, "")}-[0-9_-]+\\.db$`);
  const matches = names.filter((n) => pattern.test(n)).sort().reverse();
  const present = new Set(names);
  return matches.slice(keep).flatMap((n) => [n, `${n}-journal`].filter((x) => present.has(x)));
}

/** Deletes old backups beyond `retention`. Returns the names it removed. */
function pruneBackups(backupDir, retention = RETENTION) {
  if (!fs.existsSync(backupDir)) return [];
  const names = fs.readdirSync(backupDir);
  const removed = [];
  for (const [kind, keep] of Object.entries(retention)) {
    for (const name of backupsToPrune(names, kind, keep)) {
      fs.rmSync(path.join(backupDir, name), { force: true });
      removed.push(name);
    }
  }
  return removed;
}

/** Copies a database file and its journal (if any). A stale journal at the destination is removed. */
function copyDatabase(src, dest) {
  fs.copyFileSync(src, dest);
  const journal = `${src}-journal`;
  if (fs.existsSync(journal)) fs.copyFileSync(journal, `${dest}-journal`);
  else fs.rmSync(`${dest}-journal`, { force: true });
}

/** `dir/name`, or `dir/name-2.db`, `-3`… if that file already exists. */
function uniquePath(dir, name) {
  let candidate = path.join(dir, name);
  for (let i = 2; fs.existsSync(candidate); i++) {
    candidate = path.join(dir, name.replace(/\.db$/, `-${i}.db`));
  }
  return candidate;
}

/**
 * Today's launch backup. Call only while nothing has the database open.
 * Returns the backup path, or null when there is no database yet.
 */
function createDailyBackup({ database, backupDir, now = new Date() }) {
  if (!fs.existsSync(database) || fs.statSync(database).size === 0) return null;
  fs.mkdirSync(backupDir, { recursive: true });
  const dest = path.join(backupDir, dailyBackupName(now));
  copyDatabase(database, dest);
  return dest;
}

/**
 * Replaces `database` with `backupFile`. Call only while the server is stopped.
 * The current database is first saved as a before-restore backup, whose path
 * is returned (null if there was no database).
 */
function restoreDatabase({ database, backupFile, backupDir, now = new Date() }) {
  if (path.resolve(backupFile).toLowerCase() === path.resolve(database).toLowerCase()) {
    throw new Error("That file is your live library, not a backup.");
  }
  if (!fs.existsSync(backupFile) || fs.statSync(backupFile).size === 0) {
    throw new Error("That backup file is missing or empty.");
  }
  fs.mkdirSync(backupDir, { recursive: true });

  let safetyCopy = null;
  if (fs.existsSync(database)) {
    safetyCopy = uniquePath(backupDir, backupName("before-restore", timeStamp(now)));
    copyDatabase(database, safetyCopy);
  }
  copyDatabase(backupFile, database);
  return safetyCopy;
}

module.exports = {
  RETENTION,
  backupsToPrune,
  copyDatabase,
  createDailyBackup,
  dailyBackupName,
  dateStamp,
  pruneBackups,
  restoreDatabase,
  timeStamp,
  uniquePath,
};
