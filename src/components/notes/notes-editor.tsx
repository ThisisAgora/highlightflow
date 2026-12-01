"use client";

import { forwardRef, useImperativeHandle, useRef, useState, type KeyboardEvent } from "react";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { NoteMarkdown } from "./note-markdown";

interface NotesEditorProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Enables "Insert time" (adds the current video time at the cursor). */
  getCurrentTime?: () => number;
  /** Lets timestamps in the preview jump the video. */
  onSeek?: (seconds: number) => void;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  autoFocus?: boolean;
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  className?: string;
}

export interface NotesEditorHandle {
  focus: () => void;
}

/**
 * Markdown notes with Write / Preview tabs. Times typed like 12:34 become
 * clickable in the preview and wherever the notes are shown.
 */
export const NotesEditor = forwardRef<NotesEditorHandle, NotesEditorProps>(function NotesEditor(
  { id, value, onChange, getCurrentTime, onSeek, placeholder, rows = 4, maxLength = 10_000, autoFocus, onKeyDown, className },
  ref,
) {
  const [mode, setMode] = useState<"write" | "preview">("write");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useImperativeHandle(ref, () => ({
    focus: () => {
      setMode("write");
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      });
    },
  }));

  const insertTime = () => {
    if (!getCurrentTime) return;
    const el = textareaRef.current;
    const stamp = formatTime(getCurrentTime());
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const before = value.slice(0, start);
    const pad = before && !/\s$/.test(before) ? " " : "";
    const inserted = `${pad}${stamp} `;
    onChange(`${before}${inserted}${value.slice(end)}`.slice(0, maxLength));
    setMode("write");
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + inserted.length, start + inserted.length);
    });
  };

  const tab = (name: "write" | "preview", label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === name}
      aria-controls={`${id}-${name}`}
      onClick={() => setMode(name)}
      className={cn(
        "rounded px-2 py-0.5 text-xs",
        mode === name ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
    </button>
  );

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-center gap-1" role="tablist" aria-label="Notes view">
        {tab("write", "Write")}
        {tab("preview", "Preview")}
        <span className="ml-1 hidden text-[11px] text-muted-foreground sm:inline">Markdown · times like 12:34 become links</span>
        {getCurrentTime && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto h-6 px-2 text-xs"
            onClick={insertTime}
            title="Insert the current video time"
          >
            <Clock className="h-3 w-3" />
            Insert time
          </Button>
        )}
      </div>
      {mode === "write" ? (
        <Textarea
          id={id}
          ref={textareaRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          maxLength={maxLength}
          rows={rows}
          autoFocus={autoFocus}
          className="font-mono text-xs leading-relaxed"
        />
      ) : (
        <div id={`${id}-preview`} role="tabpanel" className="min-h-20 rounded-md border bg-background px-3 py-2">
          {value.trim() ? (
            <NoteMarkdown text={value} onSeek={onSeek} />
          ) : (
            <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
          )}
        </div>
      )}
    </div>
  );
});
