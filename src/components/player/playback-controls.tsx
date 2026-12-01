"use client";

import { Play, SkipBack, SkipForward, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HighlightPlayback } from "@/hooks/use-highlight-playback";
import { clipEnd, formatDuration, totalDuration } from "@/lib/time";
import { clamp } from "@/lib/utils";
import type { EditableHighlight } from "@/types";

interface PlaybackControlsProps {
  playback: HighlightPlayback;
  highlights: EditableHighlight[];
  currentTime: number;
  canPlay: boolean;
  onPlayAll: () => void;
}

/** "Play Highlights" button that turns into a now-playing transport while a reel runs. */
export function PlaybackControls({ playback, highlights, currentTime, canPlay, onPlayAll }: PlaybackControlsProps) {
  const segment = playback.isActive ? highlights.find((h) => h.id === playback.segmentId) : undefined;

  if (!playback.isActive || !segment) {
    return (
      <Button onClick={onPlayAll} disabled={!canPlay || highlights.length === 0} className="min-w-0">
        <Play className="fill-current" />
        <span>Play Highlights</span>
        {highlights.length > 0 && (
          <span className="hidden text-primary-foreground/70 sm:inline">· {formatDuration(totalDuration(highlights))}</span>
        )}
      </Button>
    );
  }

  const progress = clamp((currentTime - segment.startTime) / (clipEnd(segment) - segment.startTime), 0, 1);
  const single = playback.mode === "single";

  return (
    <div className="flex min-w-0 items-center gap-1 rounded-lg border bg-background p-1 pr-2 shadow-sm" role="group" aria-label="Highlight playback">
      {!single && (
        <Button variant="ghost" size="icon-sm" onClick={playback.previous} aria-label="Previous highlight" title="Previous highlight">
          <SkipBack />
        </Button>
      )}
      <Button variant="ghost" size="icon-sm" onClick={playback.stop} aria-label="Stop highlight playback" title="Stop">
        <Square className="fill-current" />
      </Button>
      {!single && (
        <Button variant="ghost" size="icon-sm" onClick={playback.next} aria-label="Next highlight" title="Next highlight">
          <SkipForward />
        </Button>
      )}
      <div className="ml-1 min-w-0 max-w-[14rem] sm:max-w-xs">
        <div className="flex items-baseline gap-1.5 text-xs">
          <span className="shrink-0 font-medium tabular-nums text-primary">
            {single ? "Clip" : `${playback.index + 1}/${playback.total}`}
          </span>
          <span className="truncate font-medium">{segment.title}</span>
        </div>
        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-primary transition-[width] duration-200 ease-linear" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    </div>
  );
}
