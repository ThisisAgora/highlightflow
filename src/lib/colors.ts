/** Rotating palette used to tie timeline segments to their highlight cards. */
const PALETTE = [
  { bar: "bg-violet-500", dot: "bg-violet-500", text: "text-violet-600 dark:text-violet-400" },
  { bar: "bg-sky-500", dot: "bg-sky-500", text: "text-sky-600 dark:text-sky-400" },
  { bar: "bg-emerald-500", dot: "bg-emerald-500", text: "text-emerald-600 dark:text-emerald-400" },
  { bar: "bg-amber-500", dot: "bg-amber-500", text: "text-amber-600 dark:text-amber-400" },
  { bar: "bg-rose-500", dot: "bg-rose-500", text: "text-rose-600 dark:text-rose-400" },
  { bar: "bg-teal-500", dot: "bg-teal-500", text: "text-teal-600 dark:text-teal-400" },
] as const;

export function highlightColor(index: number) {
  return PALETTE[((index % PALETTE.length) + PALETTE.length) % PALETTE.length]!;
}
