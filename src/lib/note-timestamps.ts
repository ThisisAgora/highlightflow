/**
 * Finds video times written in notes — "12:34", "1:02:03", "12:34.5" — so they
 * can be shown as links that jump the player there.
 */
export interface FoundTimestamp {
  /** Character offsets in the text: [start, end). */
  start: number;
  end: number;
  seconds: number;
  label: string;
}

// h:mm:ss or m:ss (minutes may be 1–3 digits for long videos), optional tenths.
// Not part of a longer number or time (e.g. "10:30:45:00", "v1.2:30").
const TIMESTAMP = /(?<![\w:.])(?:(\d{1,2}):(\d{2}):(\d{2})|(\d{1,3}):(\d{2}))(?:\.(\d))?(?![\w:]|\.\d)/g;

export function findTimestamps(text: string): FoundTimestamp[] {
  const found: FoundTimestamp[] = [];
  for (const match of text.matchAll(TIMESTAMP)) {
    const [label, h, hm, hs, m, s, tenth] = match;
    let seconds: number;
    if (h !== undefined) {
      if (Number(hm) >= 60 || Number(hs) >= 60) continue;
      seconds = Number(h) * 3600 + Number(hm) * 60 + Number(hs);
    } else {
      if (Number(s) >= 60) continue;
      seconds = Number(m) * 60 + Number(s);
    }
    if (tenth !== undefined) seconds += Number(tenth) / 10;
    found.push({ start: match.index, end: match.index + label.length, seconds, label });
  }
  return found;
}

/** Link target used for a timestamp inside rendered notes. */
export const timestampHref = (seconds: number) => `#t=${seconds}`;

/** Seconds from a timestamp link, or null for any other link. */
export function secondsFromHref(href: string | undefined): number | null {
  const match = href?.match(/^#t=(\d+(?:\.\d+)?)$/);
  return match ? Number(match[1]) : null;
}

/* ---- remark plugin ------------------------------------------------- */

// Minimal mdast shapes (avoids a direct dependency on @types/mdast).
interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
}

const SKIP = new Set(["link", "linkReference", "inlineCode", "code", "definition", "html"]);

function linkify(node: MdNode) {
  if (!node.children) return;
  const next: MdNode[] = [];
  for (const child of node.children) {
    if (child.type === "text" && child.value) {
      const stamps = findTimestamps(child.value);
      if (stamps.length === 0) {
        next.push(child);
        continue;
      }
      let at = 0;
      for (const t of stamps) {
        if (t.start > at) next.push({ type: "text", value: child.value.slice(at, t.start) });
        next.push({ type: "link", url: timestampHref(t.seconds), children: [{ type: "text", value: t.label }] });
        at = t.end;
      }
      if (at < child.value.length) next.push({ type: "text", value: child.value.slice(at) });
    } else {
      if (!SKIP.has(child.type)) linkify(child);
      next.push(child);
    }
  }
  node.children = next;
}

/** remark plugin: turns times in text (not code or existing links) into timestamp links. */
export function remarkTimestamps() {
  return (tree: MdNode) => linkify(tree);
}
