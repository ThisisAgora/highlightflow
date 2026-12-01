import "server-only";
import { youTubeThumbnailUrl, youTubeWatchUrl } from "@/lib/youtube/parse";

export interface VideoMetadata {
  youtubeId: string;
  title: string | null;
  channelName: string | null;
  thumbnailUrl: string;
}

/**
 * Looks up public video metadata through YouTube's oEmbed endpoint (no API key,
 * no media access). Duration isn't exposed by oEmbed, so it's read from the
 * IFrame player on the client and saved with the project.
 *
 * Never throws: falls back to the id-derived thumbnail when YouTube is unreachable.
 */
export async function fetchVideoMetadata(youtubeId: string): Promise<VideoMetadata> {
  const fallback: VideoMetadata = {
    youtubeId,
    title: null,
    channelName: null,
    thumbnailUrl: youTubeThumbnailUrl(youtubeId),
  };

  try {
    const endpoint = new URL("https://www.youtube.com/oembed");
    endpoint.searchParams.set("url", youTubeWatchUrl(youtubeId));
    endpoint.searchParams.set("format", "json");

    const res = await fetch(endpoint, {
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return fallback;

    const data = (await res.json()) as { title?: unknown; author_name?: unknown };
    return {
      ...fallback,
      title: typeof data.title === "string" ? data.title.slice(0, 200) : null,
      channelName: typeof data.author_name === "string" ? data.author_name.slice(0, 200) : null,
    };
  } catch {
    return fallback;
  }
}
