/**
 * Runs once when the Next.js server starts. In the desktop app it brings the
 * user's local database up to date before any request is served.
 *
 * The `NEXT_RUNTIME === "nodejs"` check must wrap the import directly: Next
 * also compiles this file for the Edge runtime and only drops the Node-only
 * import (node:fs etc.) when it can see that branch is unreachable there.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const migrationsDir = process.env.HIGHLIGHTFLOW_MIGRATIONS_DIR;
    if (!migrationsDir) return;
    const { runDesktopMigrations } = await import("./server/desktop-migrations");
    await runDesktopMigrations(migrationsDir);
  }
}
