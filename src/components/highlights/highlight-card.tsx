"use client";

import { memo, useState, type HTMLAttributes, type ReactNode } from "react";
import { NoteMarkdown } from "@/components/notes/note-markdown";
import { GripVertical, Pencil, Play, Sparkles, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { highlightColor } from "@/lib/colors";
import { BOOKMARK_CLIP_SECONDS, clipEnd, formatDuration, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { EditableHighlight } from "@/types";

interface HighlightCardProps {
  highlight: EditableHighlight;
  /** Position in the full (unfiltered) list — drives numbering and color. */
  position: number;
  active: boolean;
  readOnly?: boolean;
  canPlay: boolean;
  dragHandleProps?: HTMLAttributes<HTMLButtonElement>;
  dragging?: boolean;
  editor?: ReactNode;
  onPlay: (id: string) => void;
  onSeek: (seconds: number) => void;
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
}

export const HighlightCard = memo(function HighlightCard({
  highlight,
  position,
  active,
  readOnly,
  canPlay,
  dragHandleProps,
  dragging,
  editor,
  onPlay,
  onSeek,
  onEdit,
  onDelete,
}: HighlightCardProps) {
  const color = highlightColor(position);
  const [expanded, setExpanded] = useState(false);
  const bookmark = highlight.endTime === null;

  return (
    <article
      aria-current={active ? "true" : undefined}
      className={cn(
        "group relative rounded-lg border bg-card p-3 transition-[box-shadow,border-color,background-color]",
        active ? "border-primary/60 bg-primary/[0.04] shadow-sm ring-1 ring-primary/40" : "hover:border-foreground/15",
        dragging && "z-10 shadow-lg ring-1 ring-primary/40",
      )}
    >
      {editor ? (
        editor
      ) : (
        <div className="flex gap-2">
          {!readOnly && (
            <button
              type="button"
              aria-label={`Reorder “${highlight.title}”`}
              className="-ml-1 mt-0.5 flex h-6 w-5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground/50 hover:bg-accent hover:text-foreground active:cursor-grabbing"
              {...dragHandleProps}
            >
              <GripVertical className="h-4 w-4" />
            </button>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-2">
              <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", color.dot)} aria-hidden />
              <h3 className="min-w-0 flex-1 text-sm font-medium leading-5">
                <span className="mr-1 tabular-nums text-muted-foreground">{position + 1}.</span>
                {highlight.title}
              </h3>
              {highlight.source === "ai" && (
                <Badge variant="secondary" title="Generated with AI">
                  <Sparkles className="h-3 w-3" /> AI
                </Badge>
              )}
            </div>

            <div className="mt-1 flex items-center gap-2 pl-4 text-xs text-muted-foreground">
              <button
                type="button"
                className="rounded font-mono tabular-nums hover:text-foreground hover:underline"
                onClick={() => onSeek(highlight.startTime)}
                title="Jump to start"
              >
                {bookmark
                  ? formatTime(highlight.startTime)
                  : `${formatTime(highlight.startTime)} – ${formatTime(clipEnd(highlight))}`}
              </button>
              <span aria-hidden>·</span>
              {bookmark ? (
                <span title={`Plays ${BOOKMARK_CLIP_SECONDS}s in a reel. Give it an end time to change that.`}>
                  Bookmark
                </span>
              ) : (
                <span>{formatDuration(clipEnd(highlight) - highlight.startTime)}</span>
              )}
              {active && (
                <span className="ml-auto inline-flex items-center gap-1 font-medium text-primary">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-primary" />
                  </span>
                  Playing
                </span>
              )}
            </div>

            {highlight.notes && (
              <NoteMarkdown
                text={highlight.notes}
                onSeek={onSeek}
                className={cn(
                  "mt-2 pl-4 text-xs text-muted-foreground [&_*]:text-xs",
                  !expanded && "max-h-32 overflow-hidden [mask-image:linear-gradient(to_bottom,black_75%,transparent)]",
                )}
              />
            )}
            {highlight.notes.length > 280 && (
              <button
                type="button"
                className="mt-1 pl-4 text-xs text-primary hover:underline"
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? "Show less" : "Show all notes"}
              </button>
            )}

            {highlight.tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1 pl-4">
                {highlight.tags.map((tag) => (
                  <Badge key={tag} variant="outline">
                    #{tag}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-col gap-0.5 sm:flex-row sm:items-start sm:opacity-60 sm:transition-opacity sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => onPlay(highlight.id)}
              disabled={!canPlay}
              aria-label={`Play “${highlight.title}”`}
              title="Play clip"
            >
              <Play />
            </Button>
            {!readOnly && onEdit && (
              <Button variant="ghost" size="icon-sm" onClick={() => onEdit(highlight.id)} aria-label={`Edit “${highlight.title}”`} title="Edit">
                <Pencil />
              </Button>
            )}
            {!readOnly && onDelete && (
              <Button
                variant="ghost"
                size="icon-sm"
                className="hover:bg-destructive/10 hover:text-destructive"
                onClick={() => onDelete(highlight.id)}
                aria-label={`Delete “${highlight.title}”`}
                title="Delete"
              >
                <Trash2 />
              </Button>
            )}
          </div>
        </div>
      )}
    </article>
  );
});
