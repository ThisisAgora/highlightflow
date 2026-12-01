export type HighlightSource = "manual" | "ai";

/** A highlight as edited on the client and sent to the API. */
export interface EditableHighlight {
  id: string;
  title: string;
  /** Whole seconds. */
  startTime: number;
  /** Whole seconds, always greater than startTime. */
  endTime: number;
  notes: string;
  tags: string[];
  source: HighlightSource;
}

export interface HighlightDTO extends EditableHighlight {
  projectId: string;
  sortOrder: number;
}

interface ProjectBase {
  youtubeId: string;
  title: string;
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

export interface ProjectSummaryDTO extends ProjectBase {
  id: string;
  highlightCount: number;
}
