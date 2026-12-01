import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { describe, expect, it } from "vitest";
import { findTimestamps, remarkTimestamps, secondsFromHref, timestampHref } from "@/lib/note-timestamps";
import { acceptTagSuggestion, suggestTags } from "@/lib/search";

describe("findTimestamps", () => {
  const seconds = (text: string) => findTimestamps(text).map((t) => t.seconds);

  it("finds m:ss, mm:ss, h:mm:ss and tenths", () => {
    expect(seconds("see 1:05 and 12:34, then 1:02:03")).toEqual([65, 754, 3723]);
    expect(seconds("at 12:34.5")).toEqual([754.5]);
    expect(seconds("long video 125:00")).toEqual([7500]);
  });

  it("reports where each one is", () => {
    expect(findTimestamps("go to 2:30 now")).toEqual([{ start: 6, end: 10, seconds: 150, label: "2:30" }]);
  });

  it("ignores things that aren't video times", () => {
    expect(seconds("1:75")).toEqual([]); // seconds ≥ 60
    expect(seconds("1:75:00")).toEqual([]); // minutes ≥ 60
    expect(seconds("ratio 16:9")).toEqual([]); // needs two-digit seconds
    expect(seconds("10:30:45:00")).toEqual([]); // longer chain
    expect(seconds("v1.2:30")).toEqual([]);
    expect(seconds("abc12:34")).toEqual([]);
    expect(seconds("12:34.56")).toEqual([]);
  });

  it("round-trips through link targets", () => {
    expect(secondsFromHref(timestampHref(754.5))).toBe(754.5);
    expect(secondsFromHref("https://example.com/#t=5")).toBeNull();
    expect(secondsFromHref(undefined)).toBeNull();
  });
});

describe("remarkTimestamps", () => {
  const render = (md: string) =>
    renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm, remarkTimestamps] }, md));

  it("links times in text, lists and emphasis", () => {
    const html = render("Intro at 1:05.\n\n- **key** point 12:34\n- none here");
    expect(html).toContain('<a href="#t=65">1:05</a>');
    expect(html).toContain('<a href="#t=754">12:34</a>');
  });

  it("leaves code and existing links alone", () => {
    const html = render("`1:05` and [at 2:00](https://example.com)\n\n```\n3:00\n```");
    expect(html).not.toContain("#t=");
    expect(html).toContain('<a href="https://example.com">at 2:00</a>');
  });

  it("never renders raw HTML from notes", () => {
    const html = render('<img src=x onerror="alert(1)"> hi 1:00');
    expect(html).not.toContain("<img");
    expect(html).toContain('<a href="#t=60">1:00</a>');
  });
});

describe("suggestTags", () => {
  const known = ["negotiation", "anchoring", "Intro", "setup", "networking"];

  it("suggests tags matching the part being typed, prefix matches first", () => {
    expect(suggestTags("ne", known)).toEqual(["negotiation", "networking"]);
    expect(suggestTags("work", known)).toEqual(["networking"]);
    expect(suggestTags("in", known)).toEqual(["Intro", "anchoring", "networking"]);
  });

  it("only looks at the text after the last comma and skips tags already entered", () => {
    expect(suggestTags("negotiation, n", known)).toEqual(["networking", "anchoring", "Intro"]);
    expect(suggestTags("#INTRO, ", known)).toEqual(["negotiation", "anchoring", "setup", "networking"]);
  });

  it("shows the most used tags when nothing is typed yet", () => {
    expect(suggestTags("", known, 2)).toEqual(["negotiation", "anchoring"]);
  });

  it("doesn't suggest a tag that's already fully typed", () => {
    expect(suggestTags("setup", known)).toEqual([]);
  });

  it("accepting a suggestion replaces the fragment and readies the next tag", () => {
    expect(acceptTagSuggestion("neg", "negotiation")).toBe("negotiation, ");
    expect(acceptTagSuggestion("intro, anch", "anchoring")).toBe("intro, anchoring, ");
  });
});
