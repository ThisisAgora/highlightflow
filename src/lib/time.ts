const pad = (n: number) => n.toString().padStart(2, "0");

/** Times are stored to a tenth of a second. */
export function roundTenth(seconds: number): number {
  return Math.round(seconds * 10) / 10;
}

/**
 * A bookmark (a moment with no end) plays this long in a reel or as a clip,
 * unless the video ends first. Give it an end time to change that.
 */
export const BOOKMARK_CLIP_SECONDS = 30;

/** Where a moment stops playing: its end, or BOOKMARK_CLIP_SECONDS after a bookmark. */
export function clipEnd(moment: { startTime: number; endTime: number | null }): number {
  return moment.endTime ?? moment.startTime + BOOKMARK_CLIP_SECONDS;
}

/** 65 → "1:05", 3725 → "1:02:05". Tenths are dropped for display. */
export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * For editable time fields: like formatTime, plus tenths when there are any,
 * so editing a field and saving it unchanged never loses precision.
 * 65.4 → "1:05.4", 65 → "1:05".
 */
export function formatTimeInput(totalSeconds: number): string {
  const t = Math.max(0, roundTenth(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const tenths = Math.round((t - Math.floor(t)) * 10);
  return tenths ? `${formatTime(t)}.${tenths}` : formatTime(t);
}

/** 95 → "1m 35s", 3725 → "1h 2m". */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return sec > 0 ? `${m}m ${sec}s` : `${m}m`;
  return `${sec}s`;
}

/**
 * Parses "1:05", "1:05.4", "01:02:05", "95" or "95.4" into seconds, rounded to
 * a tenth. Returns null for anything that isn't a valid timestamp.
 */
export function parseTime(input: string): number | null {
  const value = input.trim();
  if (!value) return null;
  if (/^\d+(\.\d+)?$/.test(value)) return roundTenth(Number(value));

  const parts = value.split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  const last = parts[parts.length - 1]!;
  if (!parts.slice(0, -1).every((p) => /^\d+$/.test(p)) || !/^\d+(\.\d+)?$/.test(last)) return null;

  const numbers = parts.map(Number);
  if (numbers.slice(1).some((n) => n >= 60)) return null;
  return roundTenth(numbers.reduce((acc, n) => acc * 60 + n, 0));
}

/** Total play time of a reel (bookmarks count as BOOKMARK_CLIP_SECONDS). */
export function totalDuration(segments: readonly { startTime: number; endTime: number | null }[]) {
  return segments.reduce((sum, s) => sum + Math.max(0, clipEnd(s) - s.startTime), 0);
}
