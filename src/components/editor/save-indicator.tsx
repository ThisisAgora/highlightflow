"use client";

import { AlertCircle, Check, Loader2 } from "lucide-react";
import type { SaveStatus } from "@/hooks/use-autosave";
import { cn } from "@/lib/utils";

const LABELS: Record<SaveStatus, string> = {
  saved: "Saved",
  dirty: "Unsaved changes",
  saving: "Saving…",
  error: "Couldn't save",
  conflict: "Changed elsewhere",
};

export function SaveIndicator({ status, className }: { status: SaveStatus; className?: string }) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground",
        (status === "error" || status === "conflict") && "text-destructive",
        className,
      )}
    >
      {status === "saving" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {status === "saved" && <Check className="h-3.5 w-3.5" />}
      {status === "dirty" && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
      {(status === "error" || status === "conflict") && <AlertCircle className="h-3.5 w-3.5" />}
      {LABELS[status]}
    </span>
  );
}
