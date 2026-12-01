import { describe, expect, it } from "vitest";
import { EMPTY_FILTER, daysAgo, filterLibrary, groupByVideo, localDate, tagCounts } from "@/lib/library-filter";
import { demoteHeadings, linkTimesInNotes, markdownFileName, projectToMarkdown, videosToMarkdown } from "@/lib/markdown-export";
import type { LibraryMomentDTO } from "@/types";

const VID = "aqz-KE-bpKQ";

describe("linkTimesInNotes", () => {
  it("links times to that point of the video", () => {
    expect(linkTimesInNotes("See 1:05 and 1:02:03", VID)).toBe(
      `See [1:05](https://youtu.be/${VID}?t=65) and [1:02:03](https://youtu.be/${VID}?t=3723)`,
    );
  });

  it("leaves code, existing links and URLs alone", () => {
    const text = "`1:05` [at 2:00](https://x.y/2:00) https://example.com/a?t=3:00 then 4:00\n```\n5:00\n```";
    expect(linkTimesInNotes(text, VID)).toBe(
      `\`1:05\` [at 2:00](https://x.y/2:00) https://example.com/a?t=3:00 then [4:00](https://youtu.be/${VID}?t=240)\n\`\`\`\n5:00\n\`\`\``,
    );
  });
});

const video = { youtubeId: VID, title: "Big Buck Bunny", channelName: "Blender", notes: "## Summary\nRevenge at 9:20." };
const moments = [
  { title: "Intro", startTime: 45, endTime: 80, notes: "Meadow, see 0:50", tags: ["intro", "big idea"] },
  { title: "Look *here*", startTime: 600.5, endTime: null, notes: "", tags: [] },
];

describe("demoteHeadings", () => {
  it("nests headings, caps at six levels and skips code", () => {
    expect(demoteHeadings("# A\n## B\n##### E\n```\n# code\n```\n#hashtag", 2)).toBe(
      "### A\n#### B\n###### E\n```\n# code\n```\n#hashtag",
    );
  });
});

describe("projectToMarkdown", () => {
  const md = projectToMarkdown({ title: "Bunny best bits", description: "For the workshop.", video, moments });

  it("has the title, video link, description and video notes", () => {
    expect(md).toContain("# Bunny best bits\n");
    expect(md).toContain(`▶ [Big Buck Bunny](https://www.youtube.com/watch?v=${VID}) · Blender`);
    expect(md).toContain("For the workshop.");
    // The note's own "## Summary" nests under "## Video notes".
    expect(md).toContain(`## Video notes\n\n#### Summary\nRevenge at [9:20](https://youtu.be/${VID}?t=560).`);
  });

  it("lists each moment in order with a timestamped link, tags and linked notes", () => {
    expect(md).toContain("## Highlights (2)");
    expect(md).toContain(`### 1. Intro — [0:45–1:20](https://youtu.be/${VID}?t=45)\n\n#intro #big-idea\n\nMeadow, see [0:50](https://youtu.be/${VID}?t=50)`);
    // Bookmarks show a single time; titles are escaped so they don't turn into formatting.
    expect(md).toContain(`### 2. Look \\*here\\* — [10:00](https://youtu.be/${VID}?t=600)\n\nBookmark`);
  });

  it("ends with one newline", () => {
    expect(md.endsWith("\n")).toBe(true);
    expect(md.endsWith("\n\n")).toBe(false);
  });
});

describe("videosToMarkdown", () => {
  it("has a section per video with its notes and moments in time order", () => {
    const md = videosToMarkdown({
      title: "Library notes",
      subtitle: "Filtered by tags: #intro",
      videos: [{ video, moments: [...moments].reverse() }],
    });
    expect(md).toContain("# Library notes\n\n_Filtered by tags: \\#intro_");
    expect(md).toContain("## Big Buck Bunny");
    expect(md).toContain("### Video notes");
    expect(md.indexOf("### Intro")).toBeLessThan(md.indexOf("### Look"));
  });

  it("names files safely", () => {
    expect(markdownFileName("Bunny: best bits!")).toBe("bunny-best-bits.md");
    expect(markdownFileName("???")).toBe("notes.md");
  });
});

const moment = (id: string, youtubeId: string, created: string, tags: string[], extra: Partial<LibraryMomentDTO> = {}): LibraryMomentDTO => ({
  id,
  title: `Moment ${id}`,
  startTime: 10,
  endTime: null,
  notes: "",
  tags,
  source: "manual",
  youtubeId,
  projects: [],
  createdAt: created,
  updatedAt: created,
  ...extra,
});

const library = [
  moment("a", "vid-1", new Date(2026, 10, 1, 12).toISOString(), ["Negotiation", "anchoring"], { notes: "price first" }),
  moment("b", "vid-1", new Date(2026, 10, 20, 12).toISOString(), ["negotiation"], { startTime: 5 }),
  moment("c", "vid-2", new Date(2026, 11, 1, 9).toISOString(), ["setup"]),
];

describe("filterLibrary", () => {
  const ids = (f: Partial<typeof EMPTY_FILTER>) => filterLibrary(library, { ...EMPTY_FILTER, ...f }).map((m) => m.id);

  it("shows everything with no filters", () => {
    expect(ids({})).toEqual(["a", "b", "c"]);
  });

  it("filters by video, tags (all must match, any case), text and date range", () => {
    expect(ids({ youtubeId: "vid-1" })).toEqual(["a", "b"]);
    expect(ids({ tags: ["negotiation"] })).toEqual(["a", "b"]);
    expect(ids({ tags: ["NEGOTIATION", "anchoring"] })).toEqual(["a"]);
    expect(ids({ query: "price" })).toEqual(["a"]);
    expect(ids({ from: "2026-11-20" })).toEqual(["b", "c"]);
    expect(ids({ to: "2026-11-20" })).toEqual(["a", "b"]);
    expect(ids({ from: "2026-11-02", to: "2026-11-30" })).toEqual(["b"]);
  });
});

describe("library helpers", () => {
  it("counts tags case-insensitively, most used first", () => {
    expect(tagCounts(library)).toEqual([
      { name: "Negotiation", count: 2 },
      { name: "anchoring", count: 1 },
      { name: "setup", count: 1 },
    ]);
  });

  it("groups by video in time order", () => {
    expect(groupByVideo(library).map((g) => [g.youtubeId, g.moments.map((m) => m.id)])).toEqual([
      ["vid-1", ["b", "a"]],
      ["vid-2", ["c"]],
    ]);
  });

  it("works with local calendar dates", () => {
    expect(localDate(new Date(2026, 11, 1, 23, 30).toISOString())).toBe("2026-12-01");
    expect(daysAgo(7, new Date(2026, 11, 1, 10))).toBe("2026-11-24");
  });
});
