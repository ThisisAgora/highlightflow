"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { classifySaveError, retryDelayMs, saveErrorMessage, type SaveFailureKind } from "@/lib/save-errors";

export type SaveStatus = "saved" | "dirty" | "saving" | "error" | "conflict";

export interface SaveProblem {
  kind: Exclude<SaveFailureKind, "conflict">;
  message: string;
  /** True while an automatic retry is scheduled. */
  retrying: boolean;
}

declare global {
  interface Window {
    /** Called by the desktop shell before closing or navigating: saves now, resolves false on failure. */
    __highlightflowFlush?: () => Promise<boolean>;
  }
}

/**
 * Debounced autosave keyed on a monotonically increasing `revision`.
 * `flush()` saves immediately (used by "Save Project", Ctrl/Cmd+S and Share).
 *
 * Failed saves are retried automatically with increasing waits. A 409 from the
 * server means another window saved first: autosave stops ("conflict") until
 * the caller resolves it, e.g. by saving with overwrite or reloading.
 */
export function useAutosave<T>(
  value: T,
  revision: number,
  save: (value: T) => Promise<void>,
  delayMs = 800,
) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [problem, setProblem] = useState<SaveProblem | null>(null);
  const savedRevision = useRef(revision);
  const inflight = useRef<Promise<boolean> | null>(null);
  const latest = useRef({ value, revision });
  latest.current = { value, revision };
  const failures = useRef(0);
  const retryTimer = useRef<number | null>(null);
  const conflicted = useRef(false);

  const clearRetry = useCallback(() => {
    if (retryTimer.current !== null) window.clearTimeout(retryTimer.current);
    retryTimer.current = null;
  }, []);

  const flush = useCallback(async (): Promise<boolean> => {
    clearRetry();
    // Serialise saves so an older payload can never overwrite a newer one.
    while (inflight.current) await inflight.current;

    const { value: snapshot, revision: rev } = latest.current;
    if (rev === savedRevision.current) {
      setStatus("saved");
      setProblem(null);
      return true;
    }

    setStatus("saving");
    const attempt = (async () => {
      try {
        await save(snapshot);
        savedRevision.current = rev;
        failures.current = 0;
        conflicted.current = false;
        setProblem(null);
        setStatus(latest.current.revision === rev ? "saved" : "dirty");
        return true;
      } catch (err) {
        console.error("[autosave]", err);
        const kind = classifySaveError(err);
        if (kind === "conflict") {
          conflicted.current = true;
          setProblem(null);
          setStatus("conflict");
          return false;
        }
        setStatus("error");
        if (kind === "retry") {
          failures.current += 1;
          retryTimer.current = window.setTimeout(() => void flushRef.current(), retryDelayMs(failures.current));
        }
        setProblem({ kind, message: saveErrorMessage(err), retrying: kind === "retry" });
        return false;
      }
    })();
    inflight.current = attempt;
    try {
      return await attempt;
    } finally {
      inflight.current = null;
    }
  }, [save, clearRetry]);

  const flushRef = useRef(flush);
  flushRef.current = flush;

  // Debounced save after each edit — paused while a conflict is unresolved.
  useEffect(() => {
    if (revision === savedRevision.current || conflicted.current) return;
    setStatus((s) => (s === "saving" || s === "error" ? s : "dirty"));
    const id = window.setTimeout(() => void flush(), delayMs);
    return () => window.clearTimeout(id);
  }, [revision, flush, delayMs]);

  // Leaving the editor inside the app (e.g. back to the library) unmounts this
  // hook before the debounce fires: save on the way out instead of dropping it.
  useEffect(
    () => () => {
      clearRetry();
      if (latest.current.revision !== savedRevision.current && !conflicted.current) void flushRef.current();
    },
    [clearRetry],
  );

  // Browser tab close / reload: warn about unsaved edits.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (latest.current.revision !== savedRevision.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // Desktop shell: saves before closing the window or switching pages.
  useEffect(() => {
    const handler = () => flushRef.current();
    window.__highlightflowFlush = handler;
    return () => {
      if (window.__highlightflowFlush === handler) delete window.__highlightflowFlush;
    };
  }, []);

  /** Clears a conflict so the next save goes through (the caller decides how). */
  const resolveConflict = useCallback(() => {
    conflicted.current = false;
    setStatus(latest.current.revision === savedRevision.current ? "saved" : "dirty");
  }, []);

  /** Treats the current edits as saved: used before discarding them on purpose (reload). */
  const discardUnsaved = useCallback(() => {
    clearRetry();
    savedRevision.current = latest.current.revision;
  }, [clearRetry]);

  return { status, problem, flush, resolveConflict, discardUnsaved };
}
