"use client";

import { useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { highlightColor } from "@/lib/colors";
import { formatTime } from "@/lib/time";
import { clamp, cn } from "@/lib/utils";

interface TimelineSegment {
  id: string;
  title: string;
  startTime: number;
  /** null = bookmark: drawn as a thin marker. */
  endTime: number | null;
}

interface TimelineProps {
  duration: number;
  currentTime: number;
  segments: readonly TimelineSegment[];
  activeId?: string | null;
  markStart?: number | null;
  markEnd?: number | null;
  onSeek: (seconds: number) => void;
}

/** Scrubbable overview of the whole video with highlight ranges drawn on top. */
export function Timeline({ duration, currentTime, segments, activeId, markStart = null, markEnd = null, onSeek }: TimelineProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; time: number } | null>(null);

  if (!duration) {
    return <div className="h-10 animate-pulse rounded-lg bg-muted" aria-hidden />;
  }

  const pct = (t: number) => `${clamp((t / duration) * 100, 0, 100)}%`;

  const timeAt = (event: MouseEvent<HTMLDivElement>) => {
    const rect = trackRef.current!.getBoundingClientRect();
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    return { x: ratio * rect.width, time: ratio * duration };
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 30 : 5;
    if (event.key === "ArrowLeft") onSeek(Math.max(0, currentTime - step));
    else if (event.key === "ArrowRight") onSeek(Math.min(duration, currentTime + step));
    else if (event.key === "Home") onSeek(0);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const pendingEnd = markStart !== null ? (markEnd ?? Math.max(currentTime, markStart)) : null;

  return (
    <div className="space-y-1.5">
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Video timeline"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        aria-valuetext={formatTime(currentTime)}
        className="group relative h-10 cursor-pointer select-none overflow-hidden rounded-lg bg-muted outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        onClick={(e) => onSeek(timeAt(e).time)}
        onMouseMove={(e) => setHover(timeAt(e))}
        onMouseLeave={() => setHover(null)}
        onKeyDown={onKeyDown}
      >
        {segments.map((s, i) => (
          <div
            key={s.id}
            title={
              s.endTime === null
                ? `${s.title} · bookmark at ${formatTime(s.startTime)}`
                : `${s.title} · ${formatTime(s.startTime)}–${formatTime(s.endTime)}`
            }
            className={cn(
              "pointer-events-none absolute inset-y-2 min-w-[3px] rounded-[3px] opacity-60 transition-opacity",
              highlightColor(i).bar,
              s.endTime === null && "inset-y-1 w-[3px]",
              s.id === activeId && "inset-y-1 opacity-100 ring-2 ring-foreground/70",
            )}
            style={{ left: pct(s.startTime), width: s.endTime === null ? undefined : pct(s.endTime - s.startTime) }}
          />
        ))}

        {markStart !== null && pendingEnd !== null && pendingEnd > markStart && (
          <div
            className="pointer-events-none absolute inset-y-1 rounded-[3px] border border-dashed border-primary bg-primary/15"
            style={{ left: pct(markStart), width: pct(pendingEnd - markStart) }}
          />
        )}
        {markStart !== null && (
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-primary" style={{ left: pct(markStart) }} />
        )}
        {markEnd !== null && (
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-primary" style={{ left: pct(markEnd) }} />
        )}

        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-foreground shadow-[0_0_0_1px_hsl(var(--background))]"
          style={{ left: pct(currentTime) }}
        />

        {hover && (
          <>
            <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground/30" style={{ left: hover.x }} />
            <div
              className="pointer-events-none absolute top-1 -translate-x-1/2 rounded bg-foreground px-1.5 py-0.5 font-mono text-[10px] text-background"
              style={{ left: clamp(hover.x, 22, (trackRef.current?.clientWidth ?? 0) - 22) }}
            >
              {formatTime(hover.time)}
            </div>
          </>
        )}
      </div>
      <div className="flex justify-between font-mono text-[11px] tabular-nums text-muted-foreground">
        <span>{formatTime(currentTime)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}
