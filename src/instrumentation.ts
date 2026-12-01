/**
 * Runs once when the Next.js server starts. In the desktop app it brings the
 * user's local database up to date before any request is served.
 */
export async function register() {
  const migrationsDir = process.env.HIGHLIGHTFLOW_MIGRATIONS_DIR;
  if (process.env.NEXT_RUNTIME !== "nodejs" || !migrationsDir) return;
  const { runDesktopMigrations } = await import("./server/desktop-migrations");
  await runDesktopMigrations(migrationsDir);
}
