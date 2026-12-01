"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Plus, Save, Share2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { HighlightList } from "@/components/highlights/highlight-list";
import type { HighlightPatch } from "@/components/highlights/highlight-edit-form";
import { Logo } from "@/components/logo";
import { PlaybackControls } from "@/components/player/playback-controls";
import { Timeline } from "@/components/player/timeline";
import { YouTubePlayer } from "@/components/player/youtube-player";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { useAutosave } from "@/hooks/use-autosave";
import { useHighlightPlayback } from "@/hooks/use-highlight-playback";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useYouTubePlayer } from "@/hooks/use-youtube-player";
import { ApiError, apiFetch } from "@/lib/api-client";
import { formatTime, roundTenth } from "@/lib/time";
import { createId } from "@/lib/utils";
import type { ProjectDTO } from "@/types";
import { VideoNotesPanel } from "@/components/notes/video-notes-panel";
import { MarkerPanel } from "./marker-panel";
import { editorReducer, initEditorState, type ProjectDraft } from "./project-reducer";
import { SaveIndicator } from "./save-indicator";
import { SaveProblemBanner } from "./save-problem-banner";
import { ShareDialog } from "./share-dialog";
import { ProjectTitleInput } from "./project-title-input";

/** Remembered per computer: pause the video while writing a bookmark note. */
const PAUSE_ON_BOOKMARK_KEY = "highlightflow.pauseOnBookmark";

interface GeneratedHighlightResponse {
  highlights: { title: string; startTime: number; endTime: number; notes?: string; tags?: string[] }[];
}

export function ProjectEditor({ project, desktop = false }: { project: ProjectDTO; desktop?: boolean }) {
  const [{ draft, revision }, dispatch] = useReducer(editorReducer, project, initEditorState);
  const { highlights } = draft;

  /* ---- Player & playback ---- */
  const player = useYouTubePlayer(project.youtubeId);
  const { controls } = player;
  const playback = useHighlightPlayback(controls, player.subscribeState);
  const duration = player.duration || draft.durationSeconds || 0;

  // Persist the real duration once the player knows it.
  useEffect(() => {
    const d = Math.round(player.duration);
    if (d > 0) dispatch({ type: "setDuration", durationSeconds: d });
  }, [player.duration]);

  // Arriving from the Library with ?t=754 (seconds): jump there once the player is ready.
  const startAt = useRef<number | null>(null);
  useEffect(() => {
    const t = Number(new URLSearchParams(window.location.search).get("t"));
    startAt.current = Number.isFinite(t) && t > 0 ? t : null;
  }, []);
  useEffect(() => {
    if (!player.ready || startAt.current === null) return;
    controls.seekTo(startAt.current);
    startAt.current = null;
  }, [player.ready, controls]);

  // Keep an active reel in sync with edits (reorder, retime, delete).
  const { sync } = playback;
  useEffect(() => sync(highlights), [highlights, sync]);

  /* ---- Persistence ---- */
  // The server's updatedAt as of our last load/save: lets the server refuse a
  // save that would overwrite changes made in another window (409).
  const serverUpdatedAt = useRef(project.updatedAt);
  const overwriteNext = useRef(false);
  const save = useCallback(
    async (d: ProjectDraft) => {
      const saved = await apiFetch<ProjectDTO>(`/api/projects/${project.id}`, {
        method: "PUT",
        json: {
          title: d.title.trim() || "Untitled video",
          description: d.description,
          videoNotes: d.videoNotes,
          durationSeconds: d.durationSeconds ?? undefined,
          highlights: d.highlights,
          expectedUpdatedAt: overwriteNext.current ? undefined : serverUpdatedAt.current,
        },
      });
      serverUpdatedAt.current = saved.updatedAt;
      overwriteNext.current = false;
    },
    [project.id],
  );
  const autosave = useAutosave(draft, revision, save);

  const saveNow = useCallback(async () => {
    const ok = await autosave.flush();
    if (ok) toast.success("Project saved");
  }, [autosave]);

  const keepMyVersion = useCallback(async () => {
    overwriteNext.current = true;
    autosave.resolveConflict();
    if (await autosave.flush()) toast.success("Saved your version");
  }, [autosave]);

  const loadOtherVersion = useCallback(() => {
    autosave.discardUnsaved();
    window.location.reload();
  }, [autosave]);

  /* ---- Markers ---- */
  const [markStart, setMarkStart] = useState<number | null>(null);
  const [markEnd, setMarkEnd] = useState<number | null>(null);
  const [name, setName] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);

  const markStartNow = useCallback(() => {
    const t = roundTenth(controls.getCurrentTime());
    setMarkStart(t);
    setMarkEnd((end) => (end !== null && end <= t ? null : end));
  }, [controls]);

  const markEndNow = useCallback(() => {
    const t = roundTenth(controls.getCurrentTime());
    if (markStart !== null && t <= markStart) {
      toast.error("End must be after the start marker", { description: `Start is at ${formatTime(markStart)}.` });
      return;
    }
    setMarkEnd(t);
  }, [controls, markStart]);

  const addHighlight = useCallback(() => {
    if (markStart === null) {
      toast.error("Mark a start point first", { description: "Press S at the moment the highlight begins." });
      return;
    }
    let end = markEnd ?? roundTenth(controls.getCurrentTime());
    if (duration > 0) end = Math.min(end, roundTenth(duration));
    if (end <= markStart) {
      toast.error("End must be after start", { description: "Play forward, then press E to mark the end." });
      return;
    }
    const title = name.trim() || `Highlight ${highlights.length + 1}`;
    dispatch({
      type: "add",
      highlight: { id: createId(), title, startTime: markStart, endTime: end, notes: "", tags: [], source: "manual" },
    });
    setMarkStart(null);
    setMarkEnd(null);
    setName("");
    nameRef.current?.blur();
    toast.success(`Added “${title}”`, { description: `${formatTime(markStart)} – ${formatTime(end)}` });
  }, [controls, duration, highlights.length, markEnd, markStart, name]);

  /* ---- Bookmarks (B) ---- */
  const [pauseOnBookmark, setPauseOnBookmark] = useState(false);
  useEffect(() => {
    setPauseOnBookmark(window.localStorage.getItem(PAUSE_ON_BOOKMARK_KEY) === "1");
  }, []);
  const changePauseOnBookmark = useCallback((pause: boolean) => {
    setPauseOnBookmark(pause);
    window.localStorage.setItem(PAUSE_ON_BOOKMARK_KEY, pause ? "1" : "0");
  }, []);

  const [editRequest, setEditRequest] = useState<{ id: string; nonce: number } | null>(null);
  const dropBookmark = useCallback(() => {
    if (!player.ready) return;
    const t = roundTenth(controls.getCurrentTime());
    const id = createId();
    const title = name.trim() || `Bookmark at ${formatTime(t)}`;
    dispatch({ type: "add", highlight: { id, title, startTime: t, endTime: null, notes: "", tags: [], source: "manual" } });
    setName("");
    if (pauseOnBookmark) controls.pause();
    setEditRequest({ id, nonce: Date.now() });
  }, [controls, name, pauseOnBookmark, player.ready]);

  /* ---- Tag suggestions ---- */
  const [libraryTags, setLibraryTags] = useState<string[]>([]);
  useEffect(() => {
    apiFetch<{ name: string }[]>("/api/tags")
      .then((tags) => setLibraryTags(tags.map((t) => t.name)))
      .catch(() => {}); // suggestions are a nicety; editing works without them
  }, []);
  const knownTags = useMemo(() => {
    const seen = new Set(libraryTags.map((t) => t.toLowerCase()));
    const fresh = highlights.flatMap((h) => h.tags).filter((t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
    return [...libraryTags, ...fresh];
  }, [libraryTags, highlights]);

  /* ---- Highlight actions ---- */
  const { playOne, playAll: startReel } = playback;
  const playClip = useCallback(
    (id: string) => {
      const h = highlights.find((x) => x.id === id);
      if (h) playOne(h);
    },
    [highlights, playOne],
  );

  const playAll = useCallback(() => {
    if (highlights.length === 0) {
      toast("Add a highlight first");
      return;
    }
    startReel(highlights);
  }, [highlights, startReel]);

  const updateHighlight = useCallback((id: string, patch: HighlightPatch) => {
    dispatch({ type: "update", id, patch });
  }, []);

  const deleteHighlight = useCallback(
    (id: string) => {
      const index = highlights.findIndex((h) => h.id === id);
      const highlight = highlights[index];
      if (!highlight) return;
      dispatch({ type: "remove", id });
      toast(`Deleted “${highlight.title}”`, {
        duration: 8000,
        action: { label: "Undo", onClick: () => dispatch({ type: "insert", highlight, index }) },
      });
    },
    [highlights],
  );

  const moveHighlight = useCallback((activeId: string, overId: string) => {
    dispatch({ type: "move", activeId, overId });
  }, []);

  /* ---- AI extension point ---- */
  const [generating, setGenerating] = useState(false);
  const generateWithAI = useCallback(async () => {
    setGenerating(true);
    try {
      const res = await apiFetch<GeneratedHighlightResponse>(`/api/projects/${project.id}/ai-highlights`, { method: "POST" });
      for (const h of res.highlights) {
        dispatch({
          type: "add",
          highlight: { id: createId(), title: h.title, startTime: h.startTime, endTime: h.endTime, notes: h.notes ?? "", tags: h.tags ?? [], source: "ai" },
        });
      }
      toast.success(`Added ${res.highlights.length} AI highlights`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 501) {
        toast("AI highlights are coming soon", {
          description: "Transcript-based detection of key concepts, arguments and action items is on the roadmap.",
        });
      } else {
        toast.error(err instanceof Error ? err.message : "AI generation failed");
      }
    } finally {
      setGenerating(false);
    }
  }, [project.id]);

  const aiButton = useMemo(
    () => (
      <Button variant="outline" size="sm" onClick={generateWithAI} disabled={generating} title="Generate highlights with AI">
        <Sparkles />
        <span className="hidden sm:inline">Generate with AI</span>
        <Badge variant="secondary" className="hidden sm:inline-flex">
          Soon
        </Badge>
      </Button>
    ),
    [generateWithAI, generating],
  );

  /* ---- Share ---- */
  const [shareOpen, setShareOpen] = useState(false);
  const openShare = useCallback(async () => {
    const ok = await autosave.flush();
    if (!ok && !desktop) {
      toast.error("Save failed — the shared page may be out of date.");
    }
    setShareOpen(true);
  }, [autosave, desktop]);

  /* ---- Keyboard ---- */
  useKeyboardShortcuts({
    s: markStartNow,
    e: markEndNow,
    a: addHighlight,
    b: dropBookmark,
    space: controls.toggle,
    k: controls.toggle,
    arrowleft: () => controls.seekBy(-5),
    arrowright: () => controls.seekBy(5),
    n: () => nameRef.current?.focus(),
    "mod+s": () => void saveNow(),
    escape: () => {
      const el = document.activeElement;
      if (el instanceof HTMLElement) el.blur();
    },
  });

  const activeId = playback.isActive ? playback.segmentId : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-4 lg:px-6">
          <Logo />
          <span className="text-muted-foreground/40" aria-hidden>
            /
          </span>
          <ProjectTitleInput value={draft.title} onCommit={(title) => dispatch({ type: "setTitle", title })} className="max-w-xl" />
          <SaveIndicator status={autosave.status} className="ml-auto hidden sm:inline-flex" />
        </div>
        <SaveProblemBanner
          status={autosave.status}
          problem={autosave.problem}
          onRetry={() => void autosave.flush()}
          onKeepMine={() => void keepMyVersion()}
          onLoadOther={loadOtherVersion}
        />
      </header>

      <main className="mx-auto grid w-full max-w-[1600px] flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6 lg:p-6">
        <section className="min-w-0 space-y-4" aria-label="Video">
          <YouTubePlayer containerRef={player.containerRef} ready={player.ready} error={player.error} />
          <Timeline
            duration={duration}
            currentTime={player.currentTime}
            segments={highlights}
            activeId={activeId}
            markStart={markStart}
            markEnd={markEnd}
            onSeek={controls.seekTo}
          />
          <MarkerPanel
            ref={nameRef}
            currentTime={player.currentTime}
            markStart={markStart}
            markEnd={markEnd}
            name={name}
            disabled={!player.ready}
            onNameChange={setName}
            onMarkStart={markStartNow}
            onMarkEnd={markEndNow}
            onClearStart={() => setMarkStart(null)}
            onClearEnd={() => setMarkEnd(null)}
            onSeek={controls.seekTo}
            onAdd={addHighlight}
            onBookmark={dropBookmark}
            pauseOnBookmark={pauseOnBookmark}
            onPauseOnBookmarkChange={changePauseOnBookmark}
          />
          <p className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground md:flex">
            <span className="inline-flex items-center gap-1"><Kbd>Space</Kbd> play / pause</span>
            <span className="inline-flex items-center gap-1"><Kbd>←</Kbd><Kbd>→</Kbd> seek 5s</span>
            <span className="inline-flex items-center gap-1"><Kbd>B</Kbd> bookmark + note</span>
            <span className="inline-flex items-center gap-1"><Kbd>N</Kbd> name</span>
            <span className="inline-flex items-center gap-1"><Kbd>Ctrl/⌘</Kbd><Kbd>S</Kbd> save</span>
          </p>
          <VideoNotesPanel
            videoNotes={draft.videoNotes}
            description={draft.description}
            getCurrentTime={controls.getCurrentTime}
            onSeek={controls.seekTo}
            onVideoNotesChange={(videoNotes) => dispatch({ type: "setVideoNotes", videoNotes })}
            onDescriptionChange={(description) => dispatch({ type: "setDescription", description })}
          />
        </section>

        <aside className="flex min-h-[420px] flex-col lg:sticky lg:top-[5.5rem] lg:h-[calc(100dvh-11rem)]">
          <HighlightList
            highlights={highlights}
            activeId={activeId}
            canPlay={player.ready}
            duration={duration}
            knownTags={knownTags}
            editRequest={editRequest}
            headerActions={aiButton}
            getCurrentTime={controls.getCurrentTime}
            onPlay={playClip}
            onSeek={controls.seekTo}
            onUpdate={updateHighlight}
            onDelete={deleteHighlight}
            onMove={moveHighlight}
          />
        </aside>
      </main>

      <footer className="sticky bottom-0 z-30 border-t bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/75">
        <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-4 py-3 lg:px-6">
          <Button variant="outline" onClick={addHighlight} disabled={!player.ready} title="Add Highlight (A)">
            <Plus />
            <span className="hidden sm:inline">Add Highlight</span>
          </Button>
          <PlaybackControls
            playback={playback}
            highlights={highlights}
            currentTime={player.currentTime}
            canPlay={player.ready}
            onPlayAll={playAll}
          />
          <div className="ml-auto flex items-center gap-2">
            <SaveIndicator status={autosave.status} className="sm:hidden" />
            <Button variant="ghost" onClick={saveNow} disabled={autosave.status === "saving"} title="Save Project (Ctrl/⌘+S)">
              <Save />
              <span className="hidden md:inline">Save Project</span>
            </Button>
            <Button variant="secondary" onClick={openShare}>
              <Share2 />
              <span className="hidden sm:inline">{desktop ? "Export" : "Share"}</span>
            </Button>
          </div>
        </div>
      </footer>

      <ShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        showLink={!desktop}
        shareId={project.shareId}
        title={draft.title}
        description={draft.description}
        videoNotes={draft.videoNotes}
        youtubeId={project.youtubeId}
        videoTitle={project.videoTitle}
        channelName={project.channelName}
        durationSeconds={draft.durationSeconds}
        highlights={highlights}
      />
    </div>
  );
}
