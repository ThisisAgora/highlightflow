import { filterHighlights } from "@/lib/search";
import type { LibraryMomentDTO } from "@/types";

export interface LibraryFilter {
  /** Free text across title, notes and tags (same rules as the editor's search). */
  query: string;
  /** Moments must have every one of these tags (case-insensitive). */
  tags: string[];
  /** Only this video, or null for all. */
  youtubeId: string | null;
  /** Added on or after this local date (YYYY-MM-DD), or null. */
  from: string | null;
  /** Added on or before this local date (YYYY-MM-DD), or null. */
  to: string | null;
}

export const EMPTY_FILTER: LibraryFilter = { query: "", tags: [], youtubeId: null, from: null, to: null };

/** Local calendar date of an ISO timestamp, as YYYY-MM-DD. */
export function localDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The local date `days` days before `now`, as YYYY-MM-DD (for "last 7 days" etc.). */
export function daysAgo(days: number, now = new Date()): string {
  const d = new Date(now);
  d.setDate(d.getDate() - days);
  return localDate(d.toISOString());
}

export function filterLibrary(moments: readonly LibraryMomentDTO[], f: LibraryFilter): LibraryMomentDTO[] {
  const wanted = f.tags.map((t) => t.toLowerCase());
  const narrowed = moments.filter((m) => {
    if (f.youtubeId && m.youtubeId !== f.youtubeId) return false;
    const added = localDate(m.createdAt);
    if (f.from && added < f.from) return false;
    if (f.to && added > f.to) return false;
    if (wanted.length) {
      const have = new Set(m.tags.map((t) => t.toLowerCase()));
      if (!wanted.every((t) => have.has(t))) return false;
    }
    return true;
  });
  return filterHighlights(narrowed, f.query);
}

/** Tags across `moments` with counts, most used first. */
export function tagCounts(moments: readonly LibraryMomentDTO[]): { name: string; count: number }[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const m of moments) {
    for (const tag of m.tags) {
      const key = tag.toLowerCase();
      const entry = counts.get(key) ?? { name: tag, count: 0 };
      entry.count++;
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** Groups moments by video (videos in first-seen order), each group in time order. */
export function groupByVideo<T extends Pick<LibraryMomentDTO, "youtubeId" | "startTime">>(
  moments: readonly T[],
): { youtubeId: string; moments: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const m of moments) {
    const list = groups.get(m.youtubeId) ?? [];
    list.push(m);
    groups.set(m.youtubeId, list);
  }
  return [...groups].map(([youtubeId, list]) => ({
    youtubeId,
    moments: [...list].sort((a, b) => a.startTime - b.startTime),
  }));
}
