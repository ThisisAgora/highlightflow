import { arrayMove } from "@dnd-kit/sortable";
import type { EditableHighlight, ProjectDTO } from "@/types";

export interface ProjectDraft {
  title: string;
  /** Markdown about this project. */
  description: string;
  /** Markdown about the whole video (shared with other projects on it). */
  videoNotes: string;
  durationSeconds: number | null;
  highlights: EditableHighlight[];
}

export interface EditorState {
  draft: ProjectDraft;
  /** Increments on every change; drives autosave. */
  revision: number;
}

export type EditorAction =
  | { type: "setTitle"; title: string }
  | { type: "setDescription"; description: string }
  | { type: "setVideoNotes"; videoNotes: string }
  | { type: "setDuration"; durationSeconds: number }
  | { type: "add"; highlight: EditableHighlight }
  | { type: "insert"; highlight: EditableHighlight; index: number }
  | { type: "update"; id: string; patch: Partial<Omit<EditableHighlight, "id">> }
  | { type: "remove"; id: string }
  | { type: "move"; activeId: string; overId: string };

export function initEditorState(project: ProjectDTO): EditorState {
  return {
    revision: 0,
    draft: {
      title: project.title,
      description: project.description,
      videoNotes: project.videoNotes,
      durationSeconds: project.durationSeconds,
      highlights: project.highlights.map(({ id, title, startTime, endTime, notes, tags, source }) => ({
        id,
        title,
        startTime,
        endTime,
        notes,
        tags,
        source,
      })),
    },
  };
}

function applyAction(draft: ProjectDraft, action: EditorAction): ProjectDraft {
  switch (action.type) {
    case "setTitle":
      return draft.title === action.title ? draft : { ...draft, title: action.title };
    case "setDescription":
      return draft.description === action.description ? draft : { ...draft, description: action.description };
    case "setVideoNotes":
      return draft.videoNotes === action.videoNotes ? draft : { ...draft, videoNotes: action.videoNotes };
    case "setDuration":
      return draft.durationSeconds === action.durationSeconds
        ? draft
        : { ...draft, durationSeconds: action.durationSeconds };
    case "add":
      return { ...draft, highlights: [...draft.highlights, action.highlight] };
    case "insert": {
      const highlights = [...draft.highlights];
      highlights.splice(Math.min(action.index, highlights.length), 0, action.highlight);
      return { ...draft, highlights };
    }
    case "update":
      return {
        ...draft,
        highlights: draft.highlights.map((h) => (h.id === action.id ? { ...h, ...action.patch } : h)),
      };
    case "remove":
      return { ...draft, highlights: draft.highlights.filter((h) => h.id !== action.id) };
    case "move": {
      const from = draft.highlights.findIndex((h) => h.id === action.activeId);
      const to = draft.highlights.findIndex((h) => h.id === action.overId);
      if (from < 0 || to < 0 || from === to) return draft;
      return { ...draft, highlights: arrayMove(draft.highlights, from, to) };
    }
  }
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const draft = applyAction(state.draft, action);
  return draft === state.draft ? state : { draft, revision: state.revision + 1 };
}
