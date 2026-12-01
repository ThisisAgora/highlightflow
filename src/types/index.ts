export type HighlightSource = "manual" | "ai";

/**
 * A moment as edited on the client and sent to the API. The UI still calls
 * them highlights; in the database they are Moments, shared across collections.
 */
export interface EditableHighlight {
  id: string;
  title: string;
  /** Seconds, to a tenth of a second. */
  startTime: number;
  /** Seconds (tenths), after startTime — or null for a bookmark (a single point). */
  endTime: number | null;
  notes: string;
  tags: string[];
  source: HighlightSource;
}

export interface HighlightDTO extends EditableHighlight {
  projectId: string;
  sortOrder: number;
}

/** A project is a Collection of moments on one video. */
interface ProjectBase {
  youtubeId: string;
  title: string;
  /** Markdown: what this project/reel is about. */
  description: string;
  /** Markdown: the user's notes about the whole video (shared by every project on it). */
  videoNotes: string;
  videoTitle: string | null;
  channelName: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  createdAt: string;
  updatedAt: string;
}

/** Full project, only ever returned to someone allowed to edit it. */
export interface ProjectDTO extends ProjectBase {
  id: string;
  shareId: string;
  highlights: HighlightDTO[];
}

/** Read-only view for share links. Deliberately omits the editable project id. */
export interface PublicProjectDTO extends ProjectBase {
  shareId: string;
  highlights: EditableHighlight[];
}

/** A moment as listed in the Library view: with its video and the projects holding it. */
export interface LibraryMomentDTO extends EditableHighlight {
  youtubeId: string;
  /** Projects (collections) this moment is in — empty for a loose moment. */
  projects: { id: string; title: string }[];
  createdAt: string;
  updatedAt: string;
}

/** A video in the library, with its notes. */
export interface LibraryVideoDTO {
  youtubeId: string;
  title: string | null;
  channelName: string | null;
  notes: string;
}

export interface ProjectSummaryDTO extends ProjectBase {
  id: string;
  highlightCount: number;
}
