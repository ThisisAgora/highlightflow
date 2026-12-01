import { findTimestamps } from "@/lib/note-timestamps";
import { clipEnd, formatTime } from "@/lib/time";

/**
 * Markdown export of notes — for OneNote, Notion, Obsidian, or turning into
 * training material. Every time in the output (moment times and times written
 * inside notes) links to that point of the YouTube video.
 */

export interface ExportMoment {
  title: string;
  startTime: number;
  endTime: number | null;
  notes: string;
  tags: string[];
}

export interface ExportVideo {
  youtubeId: string;
  title: string | null;
  channelName: string | null;
  notes: string;
}

export const youtubeTimeUrl = (youtubeId: string, seconds: number) =>
  `https://youtu.be/${youtubeId}?t=${Math.floor(seconds)}`;

const watchUrl = (youtubeId: string) => `https://www.youtube.com/watch?v=${youtubeId}`;

/** Markdown-special characters in plain text (titles, tags) that would change formatting. */
function escapeInline(text: string): string {
  return text.replace(/([\\`*_[\]<>#|])/g, "\\$1");
}

// Kept verbatim: fenced code, inline code, existing Markdown links, bare URLs.
const PROTECTED = /(```[\s\S]*?```|`[^`\n]*`|!?\[[^\]\n]*\]\([^)\n]*\)|<https?:\/\/[^>\s]+>|https?:\/\/\S+)/g;

/** Turns times written in notes (12:34, 1:02:03) into links to that point of the video. */
export function linkTimesInNotes(notes: string, youtubeId: string): string {
  return notes
    .split(PROTECTED)
    .map((part, i) => {
      if (i % 2 === 1) return part; // a protected match
      let out = "";
      let at = 0;
      for (const t of findTimestamps(part)) {
        out += `${part.slice(at, t.start)}[${t.label}](${youtubeTimeUrl(youtubeId, t.seconds)})`;
        at = t.end;
      }
      return out + part.slice(at);
    })
    .join("");
}

/**
 * Pushes headings inside notes down `levels` levels (## → ####), capped at
 * ######, so a note's own headings nest under the section they're placed in.
 * Fenced code is left alone.
 */
export function demoteHeadings(text: string, levels: number): string {
  let inFence = false;
  return text
    .split("\n")
    .map((line) => {
      if (/^\s{0,3}```/.test(line)) inFence = !inFence;
      if (inFence) return line;
      return line.replace(/^(\s{0,3})(#{1,6})(?=\s|$)/, (_m, indent: string, hashes: string) =>
        indent + "#".repeat(Math.min(6, hashes.length + levels)),
      );
    })
    .join("\n");
}

/** Notes placed under a heading of `sectionLevel`: times linked, headings nested below it. */
function notesUnder(notes: string, youtubeId: string, sectionLevel: number): string {
  return demoteHeadings(linkTimesInNotes(notes.trim(), youtubeId), sectionLevel);
}

function momentRange(m: ExportMoment): string {
  return m.endTime === null ? formatTime(m.startTime) : `${formatTime(m.startTime)}–${formatTime(clipEnd(m))}`;
}

function momentBlock(m: ExportMoment, youtubeId: string, heading: string): string[] {
  const lines = [`${heading} ${escapeInline(m.title)} — [${momentRange(m)}](${youtubeTimeUrl(youtubeId, m.startTime)})`];
  const meta: string[] = [];
  if (m.endTime === null) meta.push("Bookmark");
  if (m.tags.length) meta.push(m.tags.map((t) => `#${t.replace(/\s+/g, "-")}`).join(" "));
  if (meta.length) lines.push("", meta.join(" · "));
  if (m.notes.trim()) lines.push("", notesUnder(m.notes, youtubeId, 3));
  lines.push("");
  return lines;
}

function videoLine(video: ExportVideo): string {
  const name = escapeInline(video.title ?? "YouTube video");
  return `▶ [${name}](${watchUrl(video.youtubeId)})${video.channelName ? ` · ${escapeInline(video.channelName)}` : ""}`;
}

/** One project (collection): its description, the video's notes, then each moment in reel order. */
export function projectToMarkdown(input: {
  title: string;
  description: string;
  video: ExportVideo;
  moments: readonly ExportMoment[];
}): string {
  const { video } = input;
  const lines = [`# ${escapeInline(input.title)}`, "", videoLine(video), ""];
  if (input.description.trim()) lines.push(notesUnder(input.description, video.youtubeId, 1), "");
  if (video.notes.trim()) lines.push("## Video notes", "", notesUnder(video.notes, video.youtubeId, 2), "");
  lines.push(`## Highlights (${input.moments.length})`, "");
  input.moments.forEach((m, i) => lines.push(...momentBlock(m, video.youtubeId, `### ${i + 1}.`)));
  return `${lines.join("\n").trimEnd()}\n`;
}

/**
 * Several videos (e.g. a filtered Library view): a section per video with its
 * notes and its moments in time order.
 */
export function videosToMarkdown(input: {
  title: string;
  /** Shown under the title, e.g. which filters were applied. */
  subtitle?: string;
  videos: readonly { video: ExportVideo; moments: readonly ExportMoment[] }[];
}): string {
  const lines = [`# ${escapeInline(input.title)}`, ""];
  if (input.subtitle) lines.push(`_${escapeInline(input.subtitle)}_`, "");
  for (const { video, moments } of input.videos) {
    lines.push(`## ${escapeInline(video.title ?? "YouTube video")}`, "", videoLine(video), "");
    if (video.notes.trim()) lines.push("### Video notes", "", notesUnder(video.notes, video.youtubeId, 3), "");
    const ordered = [...moments].sort((a, b) => a.startTime - b.startTime);
    ordered.forEach((m) => lines.push(...momentBlock(m, video.youtubeId, "###")));
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export function markdownFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "notes"}.md`;
}
