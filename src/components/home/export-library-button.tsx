"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api-client";
import { downloadTextFile } from "@/lib/export-format";
import { libraryFileName, type LibraryFile } from "@/lib/library-format";

/** Downloads every project, highlight and note as one `highlightflow-library-<date>.json` file. */
export function ExportLibraryButton() {
  const [busy, setBusy] = useState(false);

  const onExport = async () => {
    setBusy(true);
    try {
      const library = await apiFetch<LibraryFile>("/api/library");
      downloadTextFile(libraryFileName(), JSON.stringify(library, null, 2));
      toast.success(`Exported ${library.projects.length} project${library.projects.length === 1 ? "" : "s"}`);
    } catch (err) {
      toast.error("Export failed", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant="outline" onClick={onExport} disabled={busy} title="Save your whole library to one file">
      {busy ? <Loader2 className="animate-spin" /> : <FileDown />}
      Export library
    </Button>
  );
}
