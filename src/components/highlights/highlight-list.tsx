"use client";

import { memo, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Bookmark, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { filterHighlights } from "@/lib/search";
import { formatDuration, totalDuration } from "@/lib/time";
import { pluralize } from "@/lib/utils";
import type { EditableHighlight } from "@/types";
import { HighlightEditForm, type HighlightPatch } from "./highlight-edit-form";
import { HighlightCard } from "./highlight-card";

interface HighlightListProps {
  highlights: EditableHighlight[];
  activeId: string | null;
  readOnly?: boolean;
  canPlay: boolean;
  duration: number;
  /** Extra controls rendered in the header (e.g. AI button). */
  headerActions?: ReactNode;
  /** Tags already used in the library, for suggestions while editing. */
  knownTags?: readonly string[];
  /** Open this highlight's editor with the cursor in its notes (e.g. a bookmark just dropped with B). */
  editRequest?: { id: string; nonce: number } | null;
  getCurrentTime: () => number;
  onPlay: (id: string) => void;
  onSeek: (seconds: number) => void;
  onUpdate?: (id: string, patch: HighlightPatch) => void;
  onDelete?: (id: string) => void;
  onMove?: (activeId: string, overId: string) => void;
}

function SortableItem({ id, disabled, children }: { id: string; disabled: boolean; children: (props: ReturnType<typeof useSortable>) => ReactNode }) {
  const sortable = useSortable({ id, disabled });
  return (
    <li
      id={`highlight-${id}`}
      ref={sortable.setNodeRef}
      style={{ transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }}
      className={sortable.isDragging ? "relative z-10" : undefined}
    >
      {children(sortable)}
    </li>
  );
}

export const HighlightList = memo(function HighlightList({
  highlights,
  activeId,
  readOnly,
  canPlay,
  duration,
  headerActions,
  knownTags,
  editRequest,
  getCurrentTime,
  onPlay,
  onSeek,
  onUpdate,
  onDelete,
  onMove,
}: HighlightListProps) {
  const dndId = useId();
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notesFirstId, setNotesFirstId] = useState<string | null>(null);

  useEffect(() => {
    if (!editRequest) return;
    setQuery("");
    setEditingId(editRequest.id);
    setNotesFirstId(editRequest.id);
    requestAnimationFrame(() =>
      document.getElementById(`highlight-${editRequest.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  }, [editRequest]);

  const closeEditor = () => {
    setEditingId(null);
    setNotesFirstId(null);
  };

  const positions = useMemo(() => new Map(highlights.map((h, i) => [h.id, i])), [highlights]);
  const visible = useMemo(() => filterHighlights(highlights, query), [highlights, query]);
  const reorderable = !readOnly && !!onMove && !query.trim() && editingId === null;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) onMove?.(String(active.id), String(over.id));
  };

  const renderCard = (h: EditableHighlight, sortable?: ReturnType<typeof useSortable>) => (
    <HighlightCard
      highlight={h}
      position={positions.get(h.id) ?? 0}
      active={h.id === activeId}
      readOnly={readOnly}
      canPlay={canPlay}
      dragging={sortable?.isDragging}
      dragHandleProps={sortable && reorderable ? { ...sortable.attributes, ...sortable.listeners } : undefined}
      onPlay={onPlay}
      onSeek={onSeek}
      onEdit={onUpdate ? setEditingId : undefined}
      onDelete={onDelete}
      editor={
        editingId === h.id && onUpdate ? (
          <HighlightEditForm
            highlight={h}
            duration={duration}
            getCurrentTime={getCurrentTime}
            knownTags={knownTags}
            focusNotes={notesFirstId === h.id}
            onSeek={onSeek}
            onCancel={closeEditor}
            onSave={(patch) => {
              onUpdate(h.id, patch);
              closeEditor();
            }}
          />
        ) : undefined
      }
    />
  );

  return (
    <section aria-label="Highlights" className="flex min-h-0 flex-1 flex-col rounded-xl border bg-card/50 shadow-sm">
      <header className="space-y-3 border-b p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Highlights</h2>
            <p className="text-xs text-muted-foreground">
              {pluralize(highlights.length, "clip")} · {formatDuration(totalDuration(highlights))} total
            </p>
          </div>
          {headerActions}
        </div>
        {highlights.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, notes, #tags"
              aria-label="Search highlights"
              className="h-8 pl-8 pr-8"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {highlights.length === 0 ? (
          <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
            <div className="grid h-10 w-10 place-items-center rounded-full bg-muted">
              <Bookmark className="h-5 w-5 text-muted-foreground" />
            </div>
            {readOnly ? (
              <p className="text-sm text-muted-foreground">No highlights in this collection yet.</p>
            ) : (
              <div className="space-y-1.5">
                <p className="text-sm font-medium">No highlights yet</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Play the video, press <Kbd>S</Kbd> where a moment starts, <Kbd>E</Kbd> where it ends, then{" "}
                  <Kbd>A</Kbd> to add it. Or press <Kbd>B</Kbd> to drop a bookmark and write a note.
                </p>
              </div>
            )}
          </div>
        ) : visible.length === 0 ? (
          <p className="px-2 py-8 text-center text-sm text-muted-foreground">No highlights match “{query}”.</p>
        ) : (
          <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={visible.map((h) => h.id)} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2">
                {visible.map((h) => (
                  <SortableItem key={h.id} id={h.id} disabled={!reorderable}>
                    {(sortable) => renderCard(h, sortable)}
                  </SortableItem>
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}
      </div>
    </section>
  );
});
