import type { EditableHighlight } from "@/types";

/**
 * Filters highlights by a free-text query across title, notes and tags.
 * Every whitespace-separated term must match. A term starting with "#" only
 * matches tags (e.g. "#intro").
 */
export function filterHighlights<T extends Pick<EditableHighlight, "title" | "notes" | "tags">>(
  highlights: readonly T[],
  query: string,
): T[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...highlights];

  return highlights.filter((h) => {
    const tags = h.tags.map((t) => t.toLowerCase());
    const haystack = `${h.title}\n${h.notes}\n${tags.join(" ")}`.toLowerCase();
    return terms.every((term) => {
      if (term.startsWith("#") && term.length > 1) {
        const tag = term.slice(1);
        return tags.some((t) => t.includes(tag));
      }
      return haystack.includes(term);
    });
  });
}

/** "ai, Embeddings , ,ml" → ["ai", "Embeddings", "ml"] (deduped, case-insensitive). */
export function parseTags(input: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of input.split(",")) {
    const tag = raw.trim().replace(/^#/, "").slice(0, 40);
    const key = tag.toLowerCase();
    if (tag && !seen.has(key)) {
      seen.add(key);
      result.push(tag);
    }
  }
  return result.slice(0, 20);
}
