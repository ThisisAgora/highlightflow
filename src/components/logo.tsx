import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("h-6 w-6", className)}>
      <rect width="24" height="24" rx="6" className="fill-primary" />
      <rect x="5" y="7" width="5" height="10" rx="1.5" className="fill-primary-foreground/50" />
      <rect x="11.5" y="7" width="7.5" height="10" rx="1.5" className="fill-primary-foreground" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2 rounded-md text-sm font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <LogoMark />
      <span className="hidden sm:inline">HighlightFlow</span>
    </Link>
  );
}
