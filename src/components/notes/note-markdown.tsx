"use client";

import { memo } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkTimestamps, secondsFromHref } from "@/lib/note-timestamps";
import { cn } from "@/lib/utils";

interface NoteMarkdownProps {
  text: string;
  /** Called when a timestamp like 12:34 is clicked. Without it, timestamps are plain text. */
  onSeek?: (seconds: number) => void;
  className?: string;
}

const remarkPlugins = [remarkGfm, remarkTimestamps];

/**
 * Renders notes as Markdown (GitHub-flavoured: lists, bold, links, tables,
 * checkboxes). Times such as 12:34 become buttons that jump the video there.
 * Raw HTML is never rendered.
 */
export const NoteMarkdown = memo(function NoteMarkdown({ text, onSeek, className }: NoteMarkdownProps) {
  const components: Components = {
    a: ({ href, children }) => {
      const seconds = secondsFromHref(href);
      if (seconds !== null) {
        if (!onSeek) return <span className="font-mono">{children}</span>;
        return (
          <button
            type="button"
            className="rounded bg-primary/10 px-1 font-mono text-primary hover:bg-primary/20"
            onClick={(e) => {
              e.stopPropagation();
              onSeek(seconds);
            }}
            title="Jump to this time"
          >
            {children}
          </button>
        );
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
          {children}
        </a>
      );
    },
  };

  return (
    <div
      className={cn(
        "space-y-2 break-words text-sm leading-relaxed",
        "[&_h1]:text-base [&_h1]:font-semibold [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:text-sm [&_h3]:font-medium",
        "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5",
        "[&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
        "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs",
        "[&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-muted [&_pre]:p-2",
        "[&_table]:w-full [&_table]:text-xs [&_td]:border [&_td]:px-1.5 [&_th]:border [&_th]:px-1.5",
        "[&_hr]:my-3 [&_strong]:font-semibold",
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={remarkPlugins} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
});
