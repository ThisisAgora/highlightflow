"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  HighlightPlaybackEngine,
  TICK_INTERVAL_MS,
  type PlaybackSegment,
} from "@/lib/playback/engine";
import type { PlayerControls } from "./use-youtube-player";

/** React binding for HighlightPlaybackEngine. */
export function useHighlightPlayback(
  controls: PlayerControls,
  subscribeState: (listener: (state: number) => void) => () => void,
) {
  const [engine] = useState(
    () =>
      new HighlightPlaybackEngine({
        seekTo: (s) => controls.seekTo(s),
        play: () => controls.play(),
        pause: () => controls.pause(),
        getCurrentTime: () => controls.getCurrentTime(),
      }),
  );

  const snapshot = useSyncExternalStore(
    engine.subscribe,
    engine.getSnapshot,
    () => HighlightPlaybackEngine.idleSnapshot,
  );

  // High-frequency playhead polling only while a reel is active.
  useEffect(() => {
    if (snapshot.status !== "playing") return;
    const id = window.setInterval(engine.tick, TICK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [engine, snapshot.status]);

  useEffect(() => subscribeState(engine.handlePlayerState), [engine, subscribeState]);
  useEffect(() => () => engine.stop(), [engine]);

  const playAll = useCallback(
    (segments: readonly PlaybackSegment[], startId?: string) => engine.start(segments, { mode: "all", startId }),
    [engine],
  );
  const playOne = useCallback(
    (segment: PlaybackSegment) => engine.start([segment], { mode: "single" }),
    [engine],
  );
  const next = useCallback(() => engine.next(), [engine]);
  const previous = useCallback(() => engine.previous(), [engine]);
  const stop = useCallback(() => engine.stop(), [engine]);
  const sync = useCallback((segments: readonly PlaybackSegment[]) => engine.updateSegments(segments), [engine]);

  return {
    ...snapshot,
    isActive: snapshot.status === "playing",
    playAll,
    playOne,
    next,
    previous,
    stop,
    sync,
  };
}

export type HighlightPlayback = ReturnType<typeof useHighlightPlayback>;
