"use client";

import { forwardRef } from "react";
import { ArrowLeftToLine, ArrowRightToLine, BookmarkPlus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { formatDuration, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";

interface MarkerPanelProps {
  currentTime: number;
  markStart: number | null;
  markEnd: number | null;
  name: string;
  disabled?: boolean;
  onNameChange: (name: string) => void;
  onMarkStart: () => void;
  onMarkEnd: () => void;
  onClearStart: () => void;
  onClearEnd: () => void;
  onSeek: (seconds: number) => void;
  onAdd: () => void;
  /** Drop a bookmark at the current time and start a note (B). */
  onBookmark: () => void;
  pauseOnBookmark: boolean;
  onPauseOnBookmarkChange: (pause: boolean) => void;
}

function MarkerValue({
  label,
  value,
  onSeek,
  onClear,
}: {
  label: string;
  value: number | null;
  onSeek: (s: number) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      {value === null ? (
        <span className="font-mono text-sm text-muted-foreground/60">--:--</span>
      ) : (
        <span className="inline-flex items-center rounded-md bg-primary/10 font-mono text-sm text-primary">
          <button
            type="button"
            className="rounded-l-md px-1.5 py-0.5 hover:bg-primary/15"
            onClick={() => onSeek(value)}
            title={`Jump to ${formatTime(value)}`}
          >
            {formatTime(value)}
          </button>
          <button
            type="button"
            className="rounded-r-md px-1 py-0.5 hover:bg-primary/15"
            onClick={onClear}
            aria-label={`Clear ${label.toLowerCase()} marker`}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}
    </div>
  );
}

/** "Mark Start / Mark End / name / Add Highlight" capture panel. */
export const MarkerPanel = forwardRef<HTMLInputElement, MarkerPanelProps>(function MarkerPanel(
  {
    currentTime,
    markStart,
    markEnd,
    name,
    disabled,
    onNameChange,
    onMarkStart,
    onMarkEnd,
    onClearStart,
    onClearEnd,
    onSeek,
    onAdd,
    onBookmark,
    pauseOnBookmark,
    onPauseOnBookmarkChange,
  },
  nameRef,
) {
  const previewEnd = markEnd ?? (markStart !== null ? currentTime : null);
  const length = markStart !== null && previewEnd !== null && previewEnd > markStart ? previewEnd - markStart : null;

  return (
    <section aria-label="Create highlight" className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Current time</div>
          <div className="font-mono text-2xl font-medium tabular-nums">{formatTime(currentTime)}</div>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={onMarkStart} disabled={disabled}>
            <ArrowLeftToLine />
            Mark Start
            <Kbd>S</Kbd>
          </Button>
          <Button variant="outline" onClick={onMarkEnd} disabled={disabled}>
            <ArrowRightToLine />
            Mark End
            <Kbd>E</Kbd>
          </Button>
          <Button
            variant="outline"
            onClick={onBookmark}
            disabled={disabled}
            title="Drop a bookmark at the current time and write a note"
          >
            <BookmarkPlus />
            Bookmark
            <Kbd>B</Kbd>
          </Button>
        </div>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 accent-primary"
            checked={pauseOnBookmark}
            onChange={(e) => onPauseOnBookmarkChange(e.target.checked)}
          />
          Pause while I write a bookmark note
        </label>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <MarkerValue label="Start" value={markStart} onSeek={onSeek} onClear={onClearStart} />
          <MarkerValue label="End" value={markEnd} onSeek={onSeek} onClear={onClearEnd} />
          <span className={cn("text-xs text-muted-foreground", length === null && "invisible")}>
            {length !== null ? formatDuration(length) : "0s"}
            {markEnd === null && length !== null ? " (to now)" : ""}
          </span>
        </div>
      </div>

      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          onAdd();
        }}
      >
        <label htmlFor="highlight-name" className="sr-only">
          Highlight name
        </label>
        <Input
          id="highlight-name"
          ref={nameRef}
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Highlight name, e.g. “How embeddings work”"
          maxLength={200}
          autoComplete="off"
          className="h-10"
        />
        <Button type="submit" className="h-10 shrink-0" disabled={disabled}>
          <Plus />
          Add Highlight
          <Kbd className="border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground">A</Kbd>
        </Button>
      </form>
    </section>
  );
});
