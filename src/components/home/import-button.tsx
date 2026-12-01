"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { LIBRARY_FORMAT, type LibraryImportResult } from "@/lib/library-format";
import type { ProjectDTO } from "@/types";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Imports a project (`.highlights.json`) or a whole-library backup exported from HighlightFlow. */
export function ImportButton() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (file: File) => {
    setBusy(true);
    try {
      let json: unknown;
      try {
        json = JSON.parse(await file.text());
      } catch {
        throw new Error("That file isn't a HighlightFlow export.");
      }

      if ((json as { format?: unknown } | null)?.format === LIBRARY_FORMAT) {
        const result = await apiFetch<LibraryImportResult>("/api/library", { method: "POST", json });
        toast.success(`Imported ${plural(result.imported, "project")}`, {
          description: result.skipped ? `${plural(result.skipped, "project")} already in your library were skipped.` : undefined,
        });
        router.refresh();
        return;
      }

      const project = await apiFetch<ProjectDTO>("/api/projects/import", { method: "POST", json });
      toast.success(`Imported “${project.title}”`);
      router.push(`/project/${project.id}`);
    } catch (err) {
      toast.error("Import failed", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onFile(file);
        }}
      />
      <Button
        variant="outline"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        title="Import a project file or a whole-library backup"
      >
        {busy ? <Loader2 className="animate-spin" /> : <FileUp />}
        Import
      </Button>
    </>
  );
}
