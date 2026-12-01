"use client";

import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SaveProblem, SaveStatus } from "@/hooks/use-autosave";

/**
 * A clear, persistent warning under the header whenever the latest edits are
 * not saved — far harder to miss than the small status text.
 */
export function SaveProblemBanner({
  status,
  problem,
  onRetry,
  onKeepMine,
  onLoadOther,
}: {
  status: SaveStatus;
  problem: SaveProblem | null;
  onRetry: () => void;
  onKeepMine: () => void;
  onLoadOther: () => void;
}) {
  if (status === "conflict") {
    return (
      <Banner>
        <p className="min-w-0 flex-1">
          <strong className="font-semibold">This project was changed in another window or tab.</strong> Your edits here
          aren&apos;t saved yet. Keep your version (replaces the other one), or load the other version (discards your
          unsaved edits here).
        </p>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" onClick={onKeepMine}>
            Keep my version
          </Button>
          <Button size="sm" variant="outline" onClick={onLoadOther}>
            Load the other version
          </Button>
        </div>
      </Banner>
    );
  }

  if (!problem || status === "saved") return null;

  return (
    <Banner>
      <p className="min-w-0 flex-1">
        <strong className="font-semibold">Your latest changes aren&apos;t saved.</strong> {problem.message}
        {problem.retrying
          ? " Retrying automatically — keep HighlightFlow open."
          : " Fix the problem and edit again, or try saving now."}
      </p>
      <Button size="sm" variant="outline" className="shrink-0" onClick={onRetry} disabled={status === "saving"}>
        {status === "saving" ? "Saving…" : "Retry now"}
      </Button>
    </Banner>
  );
}

function Banner({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="border-t border-destructive/30 bg-destructive/10 text-sm text-destructive">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-2 lg:px-6">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        {children}
      </div>
    </div>
  );
}
