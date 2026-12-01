"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SaveStatus = "saved" | "dirty" | "saving" | "error";

/**
 * Debounced autosave keyed on a monotonically increasing `revision`.
 * `flush()` saves immediately (used by "Save Project", Ctrl/Cmd+S and Share).
 */
export function useAutosave<T>(
  value: T,
  revision: number,
  save: (value: T) => Promise<void>,
  delayMs = 800,
) {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const savedRevision = useRef(revision);
  const inflight = useRef<Promise<boolean> | null>(null);
  const latest = useRef({ value, revision });
  latest.current = { value, revision };

  const flush = useCallback(async (): Promise<boolean> => {
    // Serialise saves so an older payload can never overwrite a newer one.
    while (inflight.current) await inflight.current;

    const { value: snapshot, revision: rev } = latest.current;
    if (rev === savedRevision.current) {
      setStatus("saved");
      return true;
    }

    setStatus("saving");
    const attempt = (async () => {
      try {
        await save(snapshot);
        savedRevision.current = rev;
        setStatus(latest.current.revision === rev ? "saved" : "dirty");
        return true;
      } catch (err) {
        console.error("[autosave]", err);
        setStatus("error");
        return false;
      }
    })();
    inflight.current = attempt;
    try {
      return await attempt;
    } finally {
      inflight.current = null;
    }
  }, [save]);

  useEffect(() => {
    if (revision === savedRevision.current) return;
    setStatus((s) => (s === "saving" ? s : "dirty"));
    const id = window.setTimeout(() => void flush(), delayMs);
    return () => window.clearTimeout(id);
  }, [revision, flush, delayMs]);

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

  return { status, flush };
}
