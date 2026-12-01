/**
 * Extension points for "Generate Highlights with AI".
 *
 * Nothing here is implemented yet. A future implementation plugs in a
 * TranscriptProvider (e.g. the official YouTube Data API captions endpoint —
 * which requires the video owner's authorisation — or user-supplied text)
 * and a HighlightGenerator (e.g. Claude via the Anthropic SDK). Generated
 * highlights are ordinary timestamp ranges saved with `source: "ai"`; no
 * media is ever processed or stored.
 */

export interface TranscriptSegment {
  /** Seconds from the start of the video. */
  start: number;
  duration: number;
  text: string;
}

export interface TranscriptProvider {
  readonly id: string;
  fetchTranscript(youtubeId: string): Promise<TranscriptSegment[]>;
}

export type HighlightCategory = "key_concept" | "main_argument" | "action_item" | "summary_moment";

export interface GeneratedHighlight {
  title: string;
  startTime: number;
  endTime: number;
  category: HighlightCategory;
  notes?: string;
  tags?: string[];
  /** 0–1 confidence reported by the model, if any. */
  confidence?: number;
}

export interface HighlightGenerationRequest {
  youtubeId: string;
  videoTitle: string | null;
  durationSeconds: number | null;
  transcript: TranscriptSegment[];
  categories: HighlightCategory[];
  maxHighlights?: number;
}

export interface HighlightGenerator {
  readonly id: string;
  generate(request: HighlightGenerationRequest): Promise<GeneratedHighlight[]>;
}
