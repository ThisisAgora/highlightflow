import "server-only";
import type { HighlightGenerator, TranscriptProvider } from "./types";

export * from "./types";

/**
 * Registry for AI providers. Return concrete implementations here once they
 * exist (for example, gated on an env var such as ANTHROPIC_API_KEY).
 */
export function getTranscriptProvider(): TranscriptProvider | null {
  return null;
}

export function getHighlightGenerator(): HighlightGenerator | null {
  return null;
}

export function isAIHighlightingEnabled(): boolean {
  return getTranscriptProvider() !== null && getHighlightGenerator() !== null;
}
