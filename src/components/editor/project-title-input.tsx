"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface ProjectTitleInputProps {
  value: string;
  onCommit: (title: string) => void;
  className?: string;
}

/** Notion-style inline title: looks like text, edits like an input. */
export function ProjectTitleInput({ value, onCommit, className }: ProjectTitleInputProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => setDraft(value), [value]);

  const commit = () => {
    const next = draft.trim();
    if (!next) setDraft(value);
    else if (next !== value) onCommit(next);
  };

  return (
    <input
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(value);
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
      maxLength={200}
      aria-label="Project title"
      spellCheck={false}
      className={cn(
        "min-w-0 flex-1 truncate rounded-md bg-transparent px-2 py-1 text-sm font-medium outline-none transition-colors hover:bg-accent focus:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60",
        className,
      )}
    />
  );
}
