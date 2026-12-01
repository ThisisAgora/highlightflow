"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";

export function DeleteProjectButton({ id, title, className }: { id: string; title: string; className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      aria-label={`Delete “${title}”`}
      title="Delete project"
      disabled={busy}
      className={cn(
        "grid h-7 w-7 place-items-center rounded-md bg-black/60 text-white/90 backdrop-blur transition hover:bg-red-600 disabled:opacity-50",
        className,
      )}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!window.confirm(`Delete “${title}” and all its highlights?\n\nThis can't be undone.`)) return;
        setBusy(true);
        try {
          await apiFetch(`/api/projects/${id}`, { method: "DELETE" });
          toast.success("Project deleted");
          router.refresh();
        } catch (err) {
          toast.error(err instanceof Error ? err.message : "Couldn't delete the project");
          setBusy(false);
        }
      }}
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}
