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

/**
 * Suggestions for a comma-separated tags field: existing tags matching the part
 * being typed (after the last comma), skipping ones already entered. Tags that
 * start with the text come first, then ones that contain it; `known` is assumed
 * to be most-used first and keeps that order within each group.
 */
export function suggestTags(input: string, known: readonly string[], limit = 6): string[] {
  const parts = input.split(",");
  const fragment = parts[parts.length - 1]!.trim().replace(/^#/, "").toLowerCase();
  const entered = new Set(parts.slice(0, -1).map((p) => p.trim().replace(/^#/, "").toLowerCase()));
  const candidates = known.filter((t) => !entered.has(t.toLowerCase()) && t.toLowerCase() !== fragment);
  if (!fragment) return candidates.slice(0, limit);
  const starts = candidates.filter((t) => t.toLowerCase().startsWith(fragment));
  const contains = candidates.filter((t) => !t.toLowerCase().startsWith(fragment) && t.toLowerCase().includes(fragment));
  return [...starts, ...contains].slice(0, limit);
}

/** Replaces the part being typed (after the last comma) with `tag`, ready for the next one. */
export function acceptTagSuggestion(input: string, tag: string): string {
  const parts = input.split(",");
  parts[parts.length - 1] = parts.length > 1 ? ` ${tag}` : tag;
  return `${parts.join(",")}, `;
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
