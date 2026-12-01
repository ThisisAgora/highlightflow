import { ApiError } from "@/lib/api-client";

/** Waits between automatic save retries: 2s, 5s, 10s, then every 30s. */
const RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 30_000];

/** Delay before retry number `failures` (1 = after the first failure). */
export function retryDelayMs(failures: number): number {
  const index = Math.min(Math.max(failures, 1), RETRY_DELAYS_MS.length) - 1;
  return RETRY_DELAYS_MS[index]!;
}

/**
 * How autosave should react to a failed save:
 *  - retry:    likely temporary (server busy or restarting, network) — try again automatically.
 *  - conflict: someone else saved this project first — stop and let the user choose.
 *  - fatal:    the server rejected the data; retrying the same payload won't help.
 */
export type SaveFailureKind = "retry" | "conflict" | "fatal";

export function classifySaveError(err: unknown): SaveFailureKind {
  if (err instanceof ApiError) {
    if (err.status === 409) return "conflict";
    if (err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) return "fatal";
  }
  return "retry";
}

export function saveErrorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof TypeError) return "HighlightFlow's local server isn't responding.";
  return err instanceof Error ? err.message : "Unknown error";
}
