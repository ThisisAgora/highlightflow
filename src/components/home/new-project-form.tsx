"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Link2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api-client";
import { extractYouTubeId, youTubeThumbnailUrl } from "@/lib/youtube/parse";
import type { ProjectDTO } from "@/types";

export function NewProjectForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [navigating, startTransition] = useTransition();

  const videoId = extractYouTubeId(url);
  const busy = submitting || navigating;

  const submit = async () => {
    if (!videoId) {
      setError(url.trim() ? "That doesn't look like a YouTube video link." : "Paste a YouTube link to get started.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const project = await apiFetch<ProjectDTO>("/api/projects", { method: "POST", json: { url } });
      startTransition(() => router.push(`/project/${project.id}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      className="w-full space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="flex flex-col gap-2 rounded-xl border bg-card p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring/50 sm:flex-row">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError(null);
            }}
            placeholder="https://www.youtube.com/watch?v=…"
            aria-label="YouTube URL"
            aria-invalid={!!error}
            aria-describedby={error ? "new-project-error" : undefined}
            autoFocus
            inputMode="url"
            autoComplete="off"
            className="h-11 border-0 pl-9 text-base shadow-none focus-visible:ring-0"
          />
        </div>
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <ArrowRight />}
          Create highlights
        </Button>
      </div>

      {error && (
        <p id="new-project-error" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {videoId && !error && (
        <div className="flex items-center gap-3 rounded-lg border bg-card/60 p-2 text-sm text-muted-foreground animate-in fade-in-0 slide-in-from-top-1">
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny preview, no optimisation needed */}
          <img src={youTubeThumbnailUrl(videoId)} alt="" className="h-12 w-20 rounded object-cover" />
          <span>
            Video <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground">{videoId}</code> detected
          </span>
        </div>
      )}
    </form>
  );
}
