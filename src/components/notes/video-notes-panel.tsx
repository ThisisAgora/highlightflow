"use client";

import { useState } from "react";
import { Check, NotebookPen, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NoteMarkdown } from "./note-markdown";
import { NotesEditor } from "./notes-editor";

interface NoteSectionProps {
  id: string;
  title: string;
  hint: string;
  value: string;
  emptyText: string;
  placeholder: string;
  readOnly?: boolean;
  maxLength: number;
  getCurrentTime?: () => number;
  onSeek: (seconds: number) => void;
  onChange?: (value: string) => void;
}

function NoteSection({
  id,
  title,
  hint,
  value,
  emptyText,
  placeholder,
  readOnly,
  maxLength,
  getCurrentTime,
  onSeek,
  onChange,
}: NoteSectionProps) {
  const [editing, setEditing] = useState(false);
  if (readOnly && !value.trim()) return null;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-xs text-muted-foreground">{hint}</span>
        {!readOnly && onChange && (
          <Button variant="ghost" size="sm" className="ml-auto h-7 px-2 text-xs" onClick={() => setEditing((v) => !v)}>
            {editing ? <Check /> : <Pencil />}
            {editing ? "Done" : "Edit"}
          </Button>
        )}
      </div>
      {editing && onChange ? (
        <NotesEditor
          id={id}
          value={value}
          onChange={onChange}
          getCurrentTime={getCurrentTime}
          onSeek={onSeek}
          placeholder={placeholder}
          rows={8}
          maxLength={maxLength}
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
          }}
        />
      ) : value.trim() ? (
        <NoteMarkdown text={value} onSeek={onSeek} />
      ) : (
        <button
          type="button"
          className="w-full rounded-md border border-dashed px-3 py-4 text-left text-sm text-muted-foreground hover:border-primary/50 hover:text-foreground"
          onClick={() => setEditing(true)}
        >
          {emptyText}
        </button>
      )}
    </div>
  );
}

interface VideoNotesPanelProps {
  videoNotes: string;
  description: string;
  readOnly?: boolean;
  getCurrentTime?: () => number;
  onSeek: (seconds: number) => void;
  onVideoNotesChange?: (value: string) => void;
  onDescriptionChange?: (value: string) => void;
}

/**
 * The notebook for this video: overall notes on the video (shared by every
 * project on it) and a description of this project. Saved with the project.
 */
export function VideoNotesPanel({
  videoNotes,
  description,
  readOnly,
  getCurrentTime,
  onSeek,
  onVideoNotesChange,
  onDescriptionChange,
}: VideoNotesPanelProps) {
  if (readOnly && !videoNotes.trim() && !description.trim()) return null;

  return (
    <section aria-label="Notes" className="space-y-5 rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
        <NotebookPen className="h-3.5 w-3.5" />
        Notebook
      </div>
      <NoteSection
        id="video-notes"
        title="Video notes"
        hint="Summary and key takeaways · shared by every project on this video"
        value={videoNotes}
        emptyText="Add notes about the whole video: a summary, key takeaways, things to try…"
        placeholder={"## Summary\n\n## Key takeaways\n- \n\n## Questions\n- "}
        readOnly={readOnly}
        maxLength={50_000}
        getCurrentTime={getCurrentTime}
        onSeek={onSeek}
        onChange={onVideoNotesChange}
      />
      <NoteSection
        id="project-description"
        title="About this project"
        hint="What this collection of highlights is for"
        value={description}
        emptyText="Describe this project or reel (optional)."
        placeholder="e.g. Best moments for the team workshop on negotiation."
        readOnly={readOnly}
        maxLength={10_000}
        getCurrentTime={getCurrentTime}
        onSeek={onSeek}
        onChange={onDescriptionChange}
      />
    </section>
  );
}
