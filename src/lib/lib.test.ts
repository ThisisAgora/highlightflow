import { describe, expect, it } from "vitest";
import { filterHighlights, parseTags } from "./search";
import { BOOKMARK_CLIP_SECONDS, formatDuration, formatTime, formatTimeInput, parseTime, totalDuration } from "./time";
import { extractYouTubeId } from "./youtube/parse";

describe("extractYouTubeId", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtube.com/watch?feature=share&v=dQw4w9WgXcQ&t=42", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?si=abc", "dQw4w9WgXcQ"],
    ["https://m.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/live/dQw4w9WgXcQ?feature=share", "dQw4w9WgXcQ"],
    ["youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["dQw4w9WgXcQ", "dQw4w9WgXcQ"],
  ])("parses %s", (input, expected) => {
    expect(extractYouTubeId(input)).toBe(expected);
  });

  it.each(["", "hello", "https://vimeo.com/123", "https://youtube.com/watch?v=short", "https://evil.com/watch?v=dQw4w9WgXcQ"])(
    "rejects %s",
    (input) => {
      expect(extractYouTubeId(input)).toBeNull();
    },
  );
});

describe("time helpers", () => {
  it("formats", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(322)).toBe("5:22");
    expect(formatTime(3725)).toBe("1:02:05");
    expect(formatDuration(95)).toBe("1m 35s");
    expect(formatDuration(3720)).toBe("1h 2m");
  });

  it("parses", () => {
    expect(parseTime("5:22")).toBe(322);
    expect(parseTime("1:02:05")).toBe(3725);
    expect(formatTimeInput(65.4)).toBe("1:05.4");
    expect(formatTimeInput(65)).toBe("1:05");
    expect(parseTime(formatTimeInput(3725.5))).toBe(3725.5);
    expect(totalDuration([{ startTime: 0, endTime: 10 }, { startTime: 50, endTime: null }])).toBe(10 + BOOKMARK_CLIP_SECONDS);
    expect(parseTime("95.7")).toBe(95.7);
    expect(parseTime("95.76")).toBe(95.8);
    expect(parseTime("1:05.4")).toBe(65.4);
    expect(parseTime("1:02:05.5")).toBe(3725.5);
    expect(parseTime("1:5.4.2")).toBeNull();
    expect(parseTime("1.5:30")).toBeNull();
    expect(parseTime("1:75")).toBeNull();
    expect(parseTime("abc")).toBeNull();
    expect(parseTime("")).toBeNull();
  });
});

describe("search", () => {
  const items = [
    { title: "Introduction", notes: "", tags: ["intro"] },
    { title: "Knowledge Graphs", notes: "how embeddings link", tags: ["ai", "graphs"] },
    { title: "Key Takeaway", notes: "action items", tags: [] },
  ];

  it("matches titles, notes and tags", () => {
    expect(filterHighlights(items, "graph").map((i) => i.title)).toEqual(["Knowledge Graphs"]);
    expect(filterHighlights(items, "embeddings").map((i) => i.title)).toEqual(["Knowledge Graphs"]);
    expect(filterHighlights(items, "#intro").map((i) => i.title)).toEqual(["Introduction"]);
    expect(filterHighlights(items, "key action").map((i) => i.title)).toEqual(["Key Takeaway"]);
    expect(filterHighlights(items, "  ")).toHaveLength(3);
  });

  it("parses tags", () => {
    expect(parseTags("ai, #ML , ,ai,  graphs")).toEqual(["ai", "ML", "graphs"]);
  });
});
