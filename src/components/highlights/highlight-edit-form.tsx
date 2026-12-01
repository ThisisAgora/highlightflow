"use client";

import { useState } from "react";
import { Crosshair } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NotesEditor } from "@/components/notes/notes-editor";
import { TagInput } from "@/components/notes/tag-input";
import { parseTags } from "@/lib/search";
import { formatTimeInput, parseTime, roundTenth } from "@/lib/time";
import type { EditableHighlight } from "@/types";

export type HighlightPatch = Pick<EditableHighlight, "title" | "startTime" | "endTime" | "notes" | "tags">;

interface HighlightEditFormProps {
  highlight: EditableHighlight;
  duration: number;
  getCurrentTime: () => number;
  /** Tags already used in the library, most used first. */
  knownTags?: readonly string[];
  /** Start typing in the notes box (e.g. right after dropping a bookmark). */
  focusNotes?: boolean;
  onSeek?: (seconds: number) => void;
  onSave: (patch: HighlightPatch) => void;
  onCancel: () => void;
}

export function HighlightEditForm({
  highlight,
  duration,
  getCurrentTime,
  knownTags = [],
  focusNotes = false,
  onSeek,
  onSave,
  onCancel,
}: HighlightEditFormProps) {
  const [title, setTitle] = useState(highlight.title);
  const [start, setStart] = useState(formatTimeInput(highlight.startTime));
  const [end, setEnd] = useState(highlight.endTime === null ? "" : formatTimeInput(highlight.endTime));
  const [notes, setNotes] = useState(highlight.notes);
  const [tags, setTags] = useState(highlight.tags.join(", "));
  const [error, setError] = useState<string | null>(null);

  const idPrefix = `edit-${highlight.id}`;

  const submit = () => {
    const startTime = parseTime(start);
    // A blank end makes this a bookmark: a single point in time.
    const endTime = end.trim() ? parseTime(end) : null;
    if (!title.trim()) return setError("Give the highlight a name.");
    if (startTime === null || (end.trim() && endTime === null)) return setError("Use times like 1:05, 1:05.4 or 1:02:05.");
    if (endTime !== null && endTime <= startTime) return setError("End must be after start.");
    if (duration > 0 && startTime >= duration) return setError("Start is past the end of the video.");
    onSave({
      title: title.trim(),
      startTime,
      endTime: endTime !== null && duration > 0 ? Math.min(endTime, roundTenth(duration)) : endTime,
      notes: notes.trim(),
      tags: parseTags(tags),
    });
  };

  const setToNow = (setter: (v: string) => void) => () => setter(formatTimeInput(roundTenth(getCurrentTime())));

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          // Ctrl/⌘+Enter saves from anywhere, including the notes box.
          e.preventDefault();
          e.stopPropagation();
          submit();
        }
      }}
    >
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-title`}>Title</Label>
        <Input
          id={`${idPrefix}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          autoFocus={!focusNotes}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["start", "Start", start, setStart, false],
            ["end", "End", end, setEnd, true],
          ] as const
        ).map(([key, label, value, setter, optional]) => (
          <div key={key} className="space-y-1">
            <Label htmlFor={`${idPrefix}-${key}`}>
              {label}
              {optional && <span className="font-normal text-muted-foreground"> (blank = bookmark)</span>}
            </Label>
            <div className="flex gap-1">
              <Input
                id={`${idPrefix}-${key}`}
                value={value}
                onChange={(e) => setter(e.target.value)}
                className="font-mono"
                inputMode="decimal"
                placeholder={optional ? "—" : undefined}
                aria-invalid={!(optional && !value.trim()) && parseTime(value) === null}
              />
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                onClick={setToNow(setter)}
                title={`Set ${label.toLowerCase()} to the current time`}
              >
                <Crosshair />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-notes`}>Notes</Label>
        <NotesEditor
          id={`${idPrefix}-notes`}
          value={notes}
          onChange={setNotes}
          getCurrentTime={getCurrentTime}
          onSeek={onSeek}
          placeholder="What's important here? Markdown works: **bold**, - lists, links. Times like 12:34 become links."
          rows={focusNotes ? 4 : 3}
          autoFocus={focusNotes}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-tags`}>Tags</Label>
        <TagInput id={`${idPrefix}-tags`} value={tags} onChange={setTags} known={knownTags} />
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <div className="flex items-center justify-end gap-2">
        <span className="mr-auto hidden text-[11px] text-muted-foreground sm:inline">Ctrl+Enter to save · Esc to cancel</span>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm">
          Save changes
        </Button>
      </div>
    </form>
  );
}
