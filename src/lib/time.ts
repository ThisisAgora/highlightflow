const pad = (n: number) => n.toString().padStart(2, "0");

/** 65 → "1:05", 3725 → "1:02:05". */
export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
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
 * Parses "1:05", "01:02:05", "95" or "95.4" into whole seconds.
 * Returns null for anything that isn't a valid timestamp.
 */
export function parseTime(input: string): number | null {
  const value = input.trim();
  if (!value) return null;
  if (/^\d+(\.\d+)?$/.test(value)) return Math.floor(Number(value));

  const parts = value.split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  if (!parts.every((p) => /^\d+$/.test(p))) return null;

  const numbers = parts.map(Number);
  if (numbers.slice(1).some((n) => n >= 60)) return null;
  return numbers.reduce((acc, n) => acc * 60 + n, 0);
}

export function totalDuration(segments: readonly { startTime: number; endTime: number }[]) {
  return segments.reduce((sum, s) => sum + Math.max(0, s.endTime - s.startTime), 0);
}
