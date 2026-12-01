"use client";

import { useCallback } from "react";
import Link from "next/link";
import { ExternalLink, Eye, Plus } from "lucide-react";
import { HighlightList } from "@/components/highlights/highlight-list";
import { VideoNotesPanel } from "@/components/notes/video-notes-panel";
import { Logo } from "@/components/logo";
import { PlaybackControls } from "@/components/player/playback-controls";
import { Timeline } from "@/components/player/timeline";
import { YouTubePlayer } from "@/components/player/youtube-player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useHighlightPlayback } from "@/hooks/use-highlight-playback";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useYouTubePlayer } from "@/hooks/use-youtube-player";
import { youTubeWatchUrl } from "@/lib/youtube/parse";
import type { PublicProjectDTO } from "@/types";

/** Read-only share page: watch the video and play the highlight reel. */
export function ProjectViewer({ project }: { project: PublicProjectDTO }) {
  const { highlights } = project;
  const player = useYouTubePlayer(project.youtubeId);
  const { controls } = player;
  const playback = useHighlightPlayback(controls, player.subscribeState);
  const duration = player.duration || project.durationSeconds || 0;
  const activeId = playback.isActive ? playback.segmentId : null;

  const { playOne, playAll: startReel } = playback;
  const playClip = useCallback(
    (id: string) => {
      const h = highlights.find((x) => x.id === id);
      if (h) playOne(h);
    },
    [highlights, playOne],
  );
  const playAll = useCallback(() => startReel(highlights), [highlights, startReel]);

  useKeyboardShortcuts({
    space: controls.toggle,
    k: controls.toggle,
    arrowleft: () => controls.seekBy(-5),
    arrowright: () => controls.seekBy(5),
  });

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-4 lg:px-6">
          <Logo />
          <span className="text-muted-foreground/40" aria-hidden>
            /
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-medium">{project.title}</h1>
            {project.channelName && <p className="truncate text-xs text-muted-foreground">{project.channelName}</p>}
          </div>
          <Badge variant="outline" className="shrink-0">
            <Eye className="h-3 w-3" /> View only
          </Badge>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-[1600px] flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6 lg:p-6">
        <section className="min-w-0 space-y-4" aria-label="Video">
          <YouTubePlayer containerRef={player.containerRef} ready={player.ready} error={player.error} />
          <Timeline
            duration={duration}
            currentTime={player.currentTime}
            segments={highlights}
            activeId={activeId}
            onSeek={controls.seekTo}
          />
          <VideoNotesPanel
            readOnly
            videoNotes={project.videoNotes}
            description={project.description}
            onSeek={controls.seekTo}
          />
          <p className="text-xs text-muted-foreground">
            This is a virtual highlight reel: it plays selected moments of the original YouTube video. No video was
            copied or re-uploaded.
          </p>
        </section>

        <aside className="flex min-h-[360px] flex-col lg:sticky lg:top-[5.5rem] lg:h-[calc(100dvh-11rem)]">
          <HighlightList
            highlights={highlights}
            activeId={activeId}
            readOnly
            canPlay={player.ready}
            duration={duration}
            getCurrentTime={controls.getCurrentTime}
            onPlay={playClip}
            onSeek={controls.seekTo}
          />
        </aside>
      </main>

      <footer className="sticky bottom-0 z-30 border-t bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/75">
        <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-4 py-3 lg:px-6">
          <PlaybackControls
            playback={playback}
            highlights={highlights}
            currentTime={player.currentTime}
            canPlay={player.ready}
            onPlayAll={playAll}
          />
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" asChild>
              <a href={youTubeWatchUrl(project.youtubeId)} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
                <span className="hidden sm:inline">Watch on YouTube</span>
              </a>
            </Button>
            <Button variant="secondary" asChild>
              <Link href="/">
                <Plus />
                <span className="hidden sm:inline">Make your own</span>
              </Link>
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
}
