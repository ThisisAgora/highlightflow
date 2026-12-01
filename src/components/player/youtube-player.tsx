"use client";

import type { RefObject } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface YouTubePlayerProps {
  containerRef: RefObject<HTMLDivElement | null>;
  ready: boolean;
  error: string | null;
  className?: string;
}

/** Visual shell for the IFrame player created by useYouTubePlayer. */
export function YouTubePlayer({ containerRef, ready, error, className }: YouTubePlayerProps) {
  return (
    <div className={cn("relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-sm ring-1 ring-border", className)}>
      <div ref={containerRef} className="yt-host absolute inset-0" />
      {!ready && !error && (
        <div className="absolute inset-0 grid place-items-center text-white/60">
          <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading player" />
        </div>
      )}
      {error && (
        <div className="absolute inset-0 grid place-items-center bg-black/85 p-6 text-center text-sm text-white/80">
          <div className="max-w-sm space-y-2">
            <AlertTriangle className="mx-auto h-6 w-6 text-amber-400" />
            <p>{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
