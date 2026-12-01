import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { backupDatabase, backupDir } from "./sqlite-backup";

/**
 * Applies prisma/migrations/*\/migration.sql to the desktop database on startup.
 *
 * The packaged app can't run the Prisma CLI, so it ships the SQL files and
 * applies any that haven't run yet, each in its own transaction. Tracked in
 * `_app_migrations` (separate from Prisma's own table, which only the CLI uses).
 */
export async function runDesktopMigrations(migrationsDir: string) {
  const prisma = new PrismaClient();
  try {
    await prisma.$executeRawUnsafe(
      `CREATE TABLE IF NOT EXISTS "_app_migrations" ("name" TEXT NOT NULL PRIMARY KEY, "appliedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    );
    const rows = await prisma.$queryRawUnsafe<{ name: string }[]>(`SELECT "name" FROM "_app_migrations"`);
    const applied = new Set(rows.map((r) => r.name));

    const entries = await readdir(migrationsDir, { withFileTypes: true });
    const pending = entries
      .filter((e) => e.isDirectory() && !applied.has(e.name))
      .map((e) => e.name)
      .sort();

    // Back up an existing library before changing its schema. A fresh install
    // (nothing applied yet) has nothing to protect. If the backup fails, stop:
    // better to refuse to start than to migrate without a way back.
    if (pending.length > 0 && applied.size > 0 && backupDir()) {
      const file = await backupDatabase(prisma, "premigration");
      console.log(`[migrations] backed up the database to ${file}`);
    }

    for (const name of pending) {
      const sql = await readFile(path.join(migrationsDir, name, "migration.sql"), "utf8");
      await prisma.$transaction([
        ...splitStatements(sql).map((statement) => prisma.$executeRawUnsafe(statement)),
        prisma.$executeRawUnsafe(`INSERT INTO "_app_migrations" ("name") VALUES (?)`, name),
      ]);
      console.log(`[migrations] applied ${name}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

/** Prisma's generated SQLite migrations: `--` comments and `;`-terminated statements. */
export function splitStatements(sql: string): string[] {
  return sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}
