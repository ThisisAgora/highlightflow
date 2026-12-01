"use client";

import { useState } from "react";
import { Crosshair } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { parseTags } from "@/lib/search";
import { formatTime, parseTime } from "@/lib/time";
import type { EditableHighlight } from "@/types";

export type HighlightPatch = Pick<EditableHighlight, "title" | "startTime" | "endTime" | "notes" | "tags">;

interface HighlightEditFormProps {
  highlight: EditableHighlight;
  duration: number;
  getCurrentTime: () => number;
  onSave: (patch: HighlightPatch) => void;
  onCancel: () => void;
}

export function HighlightEditForm({ highlight, duration, getCurrentTime, onSave, onCancel }: HighlightEditFormProps) {
  const [title, setTitle] = useState(highlight.title);
  const [start, setStart] = useState(formatTime(highlight.startTime));
  const [end, setEnd] = useState(formatTime(highlight.endTime));
  const [notes, setNotes] = useState(highlight.notes);
  const [tags, setTags] = useState(highlight.tags.join(", "));
  const [error, setError] = useState<string | null>(null);

  const idPrefix = `edit-${highlight.id}`;

  const submit = () => {
    const startTime = parseTime(start);
    const endTime = parseTime(end);
    if (!title.trim()) return setError("Give the highlight a name.");
    if (startTime === null || endTime === null) return setError("Use times like 1:05 or 1:02:05.");
    if (endTime <= startTime) return setError("End must be after start.");
    if (duration > 0 && startTime >= duration) return setError("Start is past the end of the video.");
    onSave({
      title: title.trim(),
      startTime,
      endTime: duration > 0 ? Math.min(endTime, Math.ceil(duration)) : endTime,
      notes: notes.trim(),
      tags: parseTags(tags),
    });
  };

  const setToNow = (setter: (v: string) => void, round: (n: number) => number) => () =>
    setter(formatTime(round(getCurrentTime())));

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
        }
      }}
    >
      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-title`}>Title</Label>
        <Input id={`${idPrefix}-title`} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoFocus />
      </div>

      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["start", "Start", start, setStart, Math.floor],
            ["end", "End", end, setEnd, Math.ceil],
          ] as const
        ).map(([key, label, value, setter, round]) => (
          <div key={key} className="space-y-1">
            <Label htmlFor={`${idPrefix}-${key}`}>{label}</Label>
            <div className="flex gap-1">
              <Input
                id={`${idPrefix}-${key}`}
                value={value}
                onChange={(e) => setter(e.target.value)}
                className="font-mono"
                inputMode="numeric"
                aria-invalid={parseTime(value) === null}
              />
              <Button
                variant="outline"
                size="icon"
                className="shrink-0"
                onClick={setToNow(setter, round)}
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
        <Textarea
          id={`${idPrefix}-notes`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="What's important here?"
          maxLength={10_000}
          rows={3}
        />
      </div>

      <div className="space-y-1">
        <Label htmlFor={`${idPrefix}-tags`}>Tags</Label>
        <Input
          id={`${idPrefix}-tags`}
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="comma, separated, tags"
        />
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      <div className="flex justify-end gap-2">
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
