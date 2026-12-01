import { describe, expect, it } from "vitest";
import { BOOKMARK_CLIP_SECONDS } from "@/lib/time";
import { PlayerState } from "@/lib/youtube/player-state";
import { HighlightPlaybackEngine, SEEK_TIMEOUT_MS, type PlayerAdapter } from "./engine";

class FakePlayer implements PlayerAdapter {
  time = 0;
  playing = false;
  seeks: number[] = [];
  seekTo(s: number) {
    this.time = s;
    this.seeks.push(s);
  }
  play() {
    this.playing = true;
  }
  pause() {
    this.playing = false;
  }
  getCurrentTime() {
    return this.time;
  }
}

const segments = [
  { id: "a", startTime: 10, endTime: 20 },
  { id: "b", startTime: 50, endTime: 60 },
  { id: "c", startTime: 90, endTime: 95 },
];

function setup() {
  const player = new FakePlayer();
  let now = 0;
  const engine = new HighlightPlaybackEngine(player, () => now);
  return { player, engine, advanceClock: (ms: number) => (now += ms) };
}

describe("HighlightPlaybackEngine", () => {
  it("plays a bookmark (no end) for BOOKMARK_CLIP_SECONDS, then moves on", () => {
    const { player, engine } = setup();
    engine.start([
      { id: "bm", startTime: 100.5, endTime: null },
      { id: "b", startTime: 200, endTime: 210 },
    ]);
    expect(player.seeks).toEqual([100.5]);
    engine.tick(); // the seek lands
    player.time = 100.5 + BOOKMARK_CLIP_SECONDS - 1;
    engine.tick();
    expect(engine.getSnapshot().segmentId).toBe("bm");
    player.time = 100.5 + BOOKMARK_CLIP_SECONDS;
    engine.tick();
    expect(engine.getSnapshot().segmentId).toBe("b");
  });

  it("seeks to the first segment and plays", () => {
    const { player, engine } = setup();
    engine.start(segments);
    expect(player.seeks).toEqual([10]);
    expect(player.playing).toBe(true);
    expect(engine.getSnapshot()).toMatchObject({ status: "playing", index: 0, total: 3, segmentId: "a" });
  });

  it("jumps to the next segment when the playhead reaches the end", () => {
    const { player, engine } = setup();
    engine.start(segments);
    engine.tick(); // seek lands
    player.time = 15;
    engine.tick();
    expect(engine.getSnapshot().segmentId).toBe("a");
    player.time = 19.95;
    engine.tick();
    expect(engine.getSnapshot().segmentId).toBe("b");
    expect(player.seeks).toEqual([10, 50]);
  });

  it("stops and pauses after the last segment", () => {
    const { player, engine } = setup();
    engine.start(segments, { startId: "c" });
    engine.tick(); // seek lands
    player.time = 95;
    engine.tick();
    expect(engine.getSnapshot().status).toBe("idle");
    expect(player.playing).toBe(false);
  });

  it("does not seek between contiguous segments", () => {
    const { player, engine } = setup();
    engine.start([
      { id: "a", startTime: 0, endTime: 10 },
      { id: "b", startTime: 10, endTime: 20 },
    ]);
    engine.tick(); // seek lands
    player.time = 9.9;
    engine.tick();
    expect(engine.getSnapshot().segmentId).toBe("b");
    expect(player.seeks).toEqual([0]);
  });

  it("ignores stale playhead readings until a seek lands", () => {
    const { player, engine, advanceClock } = setup();
    engine.start(segments);
    player.time = 120; // player hasn't reported the new position yet
    engine.tick();
    expect(engine.getSnapshot().segmentId).toBe("a");
    advanceClock(SEEK_TIMEOUT_MS + 1);
    engine.tick();
    expect(engine.getSnapshot().segmentId).toBe("b");
  });

  it("advances when the video ends", () => {
    const { engine } = setup();
    engine.start(segments, { startId: "b" });
    engine.handlePlayerState(PlayerState.ENDED);
    expect(engine.getSnapshot().segmentId).toBe("c");
  });

  it("plays a single clip then stops", () => {
    const { player, engine } = setup();
    engine.start([segments[1]!], { mode: "single" });
    engine.tick(); // seek lands
    player.time = 60;
    engine.tick();
    expect(engine.getSnapshot().status).toBe("idle");
  });

  it("follows edits made during playback", () => {
    const { engine } = setup();
    engine.start(segments, { startId: "b" });
    engine.updateSegments([segments[1]!, segments[0]!, segments[2]!]);
    expect(engine.getSnapshot()).toMatchObject({ index: 0, segmentId: "b" });
    engine.updateSegments([segments[0]!]);
    expect(engine.getSnapshot().status).toBe("idle");
  });

  it("skips invalid segments and notifies subscribers", () => {
    const { engine } = setup();
    let calls = 0;
    engine.subscribe(() => calls++);
    engine.start([{ id: "bad", startTime: 5, endTime: 5 }, ...segments]);
    expect(engine.getSnapshot()).toMatchObject({ total: 3, segmentId: "a" });
    expect(calls).toBe(1);
  });
});
