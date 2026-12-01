import "server-only";

/** True when running inside the Electron desktop shell (set by electron/main.cjs). */
export function isDesktop(): boolean {
  return process.env.HIGHLIGHTFLOW_DESKTOP === "1";
}
