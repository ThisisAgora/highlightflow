import { clipEnd } from "@/lib/time";
import { PlayerState } from "@/lib/youtube/player-state";

/**
 * Highlight playback engine.
 *
 * Plays a queue of [start, end) segments of a single YouTube video without
 * reloading the player: seek to the segment start, play, and as soon as the
 * playhead reaches the segment end, jump to the next segment's start.
 *
 * Framework-agnostic and fully unit-testable — it only talks to a small
 * PlayerAdapter, and is driven by `tick()` (called on a short interval while
 * playing) plus `handlePlayerState()` (YouTube state-change events).
 */

export interface PlaybackSegment {
  id: string;
  startTime: number;
  /** null = a bookmark: plays BOOKMARK_CLIP_SECONDS (or until the video ends). */
  endTime: number | null;
}

/** A segment as queued: always has a concrete end. */
interface QueuedSegment {
  id: string;
  startTime: number;
  endTime: number;
}

export interface PlayerAdapter {
  seekTo(seconds: number): void;
  play(): void;
  pause(): void;
  getCurrentTime(): number;
}

export type PlaybackMode = "all" | "single";

export interface EngineSnapshot {
  status: "idle" | "playing";
  mode: PlaybackMode;
  /** Position in the queue, -1 when idle. */
  index: number;
  total: number;
  segmentId: string | null;
}

/** Advance this many seconds before the end — hides the poll interval. */
export const END_EPSILON = 0.12;
/** If the playhead is already this close to the next start, don't seek (contiguous segments). */
export const CONTIGUOUS_TOLERANCE = 0.5;
/** A seek counts as "landed" once the reported time is this close to the target… */
export const SEEK_TOLERANCE = 1.5;
/** …or after this long, whichever comes first. */
export const SEEK_TIMEOUT_MS = 4000;
export const TICK_INTERVAL_MS = 50;

const IDLE_SNAPSHOT: EngineSnapshot = Object.freeze({
  status: "idle",
  mode: "all",
  index: -1,
  total: 0,
  segmentId: null,
});

function sanitize(segments: readonly PlaybackSegment[]): QueuedSegment[] {
  return segments
    .map((s) => ({ id: s.id, startTime: s.startTime, endTime: clipEnd(s) }))
    .filter((s) => Number.isFinite(s.startTime) && Number.isFinite(s.endTime) && s.endTime > s.startTime)
    .map(({ id, startTime, endTime }) => ({ id, startTime: Math.max(0, startTime), endTime }));
}

export class HighlightPlaybackEngine {
  static readonly idleSnapshot = IDLE_SNAPSHOT;

  private queue: QueuedSegment[] = [];
  private index = -1;
  private mode: PlaybackMode = "all";
  private pendingSeek: { target: number; issuedAt: number } | null = null;
  private snapshot: EngineSnapshot = IDLE_SNAPSHOT;
  private readonly listeners = new Set<() => void>();

  constructor(
    private readonly player: PlayerAdapter,
    private readonly clock: () => number = () => Date.now(),
  ) {}

  /* ---- useSyncExternalStore-compatible API (bound arrow functions) ---- */

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): EngineSnapshot => this.snapshot;

  /* ---- Commands ---- */

  get isPlaying() {
    return this.snapshot.status === "playing";
  }

  get currentSegment(): QueuedSegment | null {
    return this.isPlaying ? (this.queue[this.index] ?? null) : null;
  }

  /** Start playing `segments` in order, optionally from a specific segment id. */
  start(segments: readonly PlaybackSegment[], options: { mode?: PlaybackMode; startId?: string } = {}) {
    const queue = sanitize(segments);
    if (queue.length === 0) {
      this.stop();
      return;
    }
    this.queue = queue;
    this.mode = options.mode ?? "all";
    const startIndex = options.startId ? queue.findIndex((s) => s.id === options.startId) : 0;
    this.goTo(Math.max(0, startIndex), true);
  }

  next() {
    if (!this.isPlaying) return;
    if (this.index + 1 < this.queue.length) this.goTo(this.index + 1, false);
    else this.finish();
  }

  previous() {
    if (!this.isPlaying) return;
    this.goTo(Math.max(0, this.index - 1), true);
  }

  /** Restart the current segment from its start. */
  restart() {
    if (!this.isPlaying) return;
    this.goTo(this.index, true);
  }

  stop() {
    if (!this.isPlaying && this.queue.length === 0) return;
    this.reset();
  }

  /**
   * Keep the queue in sync while the user edits highlights mid-playback.
   * Stops if the segment currently playing was deleted.
   */
  updateSegments(segments: readonly PlaybackSegment[]) {
    if (!this.isPlaying) return;
    const currentId = this.queue[this.index]?.id;
    const valid = sanitize(segments);
    const queue = this.mode === "single" ? valid.filter((s) => s.id === currentId) : valid;
    const index = queue.findIndex((s) => s.id === currentId);
    if (index < 0) {
      this.stop();
      return;
    }
    const changed =
      queue.length !== this.queue.length ||
      queue.some((s, i) => {
        const prev = this.queue[i];
        return !prev || prev.id !== s.id || prev.startTime !== s.startTime || prev.endTime !== s.endTime;
      });
    if (!changed) return;
    this.queue = queue;
    this.index = index;
    this.emit();
  }

  /* ---- Drivers ---- */

  /** Poll the playhead. Call every ~50ms while playing. */
  tick = () => {
    const segment = this.currentSegment;
    if (!segment) return;
    const time = this.player.getCurrentTime();

    if (this.pendingSeek) {
      const { target, issuedAt } = this.pendingSeek;
      const landed = Math.abs(time - target) <= SEEK_TOLERANCE;
      if (!landed && this.clock() - issuedAt < SEEK_TIMEOUT_MS) return;
      this.pendingSeek = null;
    }

    if (time >= segment.endTime - END_EPSILON) this.next();
  };

  /** Forward YouTube onStateChange events here. */
  handlePlayerState = (state: number) => {
    if (this.isPlaying && state === PlayerState.ENDED) this.next();
  };

  /* ---- Internals ---- */

  private goTo(index: number, forceSeek: boolean) {
    const segment = this.queue[index];
    if (!segment) {
      this.reset();
      return;
    }
    this.index = index;

    const time = this.player.getCurrentTime();
    const alreadyThere = !forceSeek && Math.abs(time - segment.startTime) <= CONTIGUOUS_TOLERANCE;
    if (alreadyThere) {
      this.pendingSeek = null;
    } else {
      this.player.seekTo(segment.startTime);
      this.pendingSeek = { target: segment.startTime, issuedAt: this.clock() };
    }
    this.player.play();
    this.emit("playing");
  }

  private finish() {
    this.player.pause();
    this.reset();
  }

  private reset() {
    this.queue = [];
    this.index = -1;
    this.pendingSeek = null;
    this.emit("idle");
  }

  private emit(status: EngineSnapshot["status"] = this.snapshot.status) {
    const segment = status === "playing" ? this.queue[this.index] : undefined;
    this.snapshot = segment
      ? { status, mode: this.mode, index: this.index, total: this.queue.length, segmentId: segment.id }
      : IDLE_SNAPSHOT;
    for (const listener of this.listeners) listener();
  }
}
