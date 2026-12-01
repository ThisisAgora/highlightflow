"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadYouTubeIframeApi, type YTPlayer } from "@/lib/youtube/iframe-api";
import { describePlayerError, PlayerState } from "@/lib/youtube/player-state";

export interface PlayerControls {
  play(): void;
  pause(): void;
  toggle(): void;
  seekTo(seconds: number): void;
  seekBy(delta: number): void;
  getCurrentTime(): number;
}

const TIME_POLL_MS = 200;

/**
 * Mounts a YouTube IFrame player into `containerRef` and exposes reactive
 * state plus imperative, referentially-stable controls.
 */
export function useYouTubePlayer(videoId: string) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const stateListeners = useRef(new Set<(state: number) => void>());

  const [ready, setReady] = useState(false);
  const [playerState, setPlayerState] = useState<number>(PlayerState.UNSTARTED);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    let cancelled = false;
    let player: YTPlayer | null = null;
    // The API replaces its target element with an <iframe>; give it a child so
    // React's own node is never swapped out from under it.
    const mount = document.createElement("div");
    host.appendChild(mount);

    setReady(false);
    setError(null);

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled) return;
        player = new YT.Player(mount, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: ({ target }) => {
              if (cancelled) return;
              playerRef.current = target;
              setDuration(target.getDuration() || 0);
              setReady(true);
            },
            onStateChange: ({ data, target }) => {
              if (cancelled) return;
              setPlayerState(data);
              setCurrentTime(target.getCurrentTime() || 0);
              const d = target.getDuration();
              if (d) setDuration(d);
              stateListeners.current.forEach((listener) => listener(data));
            },
            onError: ({ data }) => {
              if (!cancelled) setError(describePlayerError(data));
            },
          },
        });
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
      playerRef.current = null;
      try {
        player?.destroy();
      } catch {
        // Player may already be gone.
      }
      host.replaceChildren();
    };
  }, [videoId]);

  useEffect(() => {
    if (!ready) return;
    const id = window.setInterval(() => {
      const t = playerRef.current?.getCurrentTime();
      if (typeof t === "number" && Number.isFinite(t)) setCurrentTime(t);
    }, TIME_POLL_MS);
    return () => window.clearInterval(id);
  }, [ready]);

  const controls = useMemo<PlayerControls>(() => {
    const getCurrentTime = () => playerRef.current?.getCurrentTime() ?? 0;
    const seekTo = (seconds: number) => {
      const target = Math.max(0, seconds);
      playerRef.current?.seekTo(target, true);
      setCurrentTime(target);
    };
    return {
      play: () => playerRef.current?.playVideo(),
      pause: () => playerRef.current?.pauseVideo(),
      toggle: () => {
        const p = playerRef.current;
        if (!p) return;
        if (p.getPlayerState() === PlayerState.PLAYING) p.pauseVideo();
        else p.playVideo();
      },
      seekTo,
      seekBy: (delta: number) => seekTo(getCurrentTime() + delta),
      getCurrentTime,
    };
  }, []);

  const subscribeState = useCallback((listener: (state: number) => void) => {
    stateListeners.current.add(listener);
    return () => {
      stateListeners.current.delete(listener);
    };
  }, []);

  return {
    containerRef,
    ready,
    error,
    playerState,
    isPlaying: playerState === PlayerState.PLAYING || playerState === PlayerState.BUFFERING,
    currentTime,
    duration,
    controls,
    subscribeState,
  };
}

export type YouTubePlayerHandle = ReturnType<typeof useYouTubePlayer>;
