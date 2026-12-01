"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, ExternalLink, FileDown, Search, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { NoteMarkdown } from "@/components/notes/note-markdown";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { downloadTextFile } from "@/lib/export-format";
import { EMPTY_FILTER, daysAgo, filterLibrary, groupByVideo, tagCounts, type LibraryFilter } from "@/lib/library-filter";
import { markdownFileName, videosToMarkdown, youtubeTimeUrl } from "@/lib/markdown-export";
import { clipEnd, formatTime } from "@/lib/time";
import { cn, formatRelativeDate, pluralize } from "@/lib/utils";
import type { LibraryMomentDTO, LibraryVideoDTO } from "@/types";

type Sort = "newest" | "video";

/** Where clicking a time goes: the moment's project in the app (if any), otherwise YouTube. */
function timeHref(m: LibraryMomentDTO, seconds: number) {
  const project = m.projects[0];
  return project ? `/project/${project.id}?t=${seconds}` : youtubeTimeUrl(m.youtubeId, seconds);
}

export function LibraryView({ moments, videos }: { moments: LibraryMomentDTO[]; videos: LibraryVideoDTO[] }) {
  const [filter, setFilter] = useState<LibraryFilter>(EMPTY_FILTER);
  const [sort, setSort] = useState<Sort>("newest");
  const update = (patch: Partial<LibraryFilter>) => setFilter((f) => ({ ...f, ...patch }));

  const videoById = useMemo(() => new Map(videos.map((v) => [v.youtubeId, v])), [videos]);
  const videosWithMoments = useMemo(() => {
    const used = new Set(moments.map((m) => m.youtubeId));
    return videos.filter((v) => used.has(v.youtubeId));
  }, [moments, videos]);
  const allTags = useMemo(() => tagCounts(moments), [moments]);
  const results = useMemo(() => filterLibrary(moments, filter), [moments, filter]);
  const groups = useMemo(() => (sort === "video" ? groupByVideo(results) : null), [results, sort]);

  const filtered =
    filter.query.trim() || filter.tags.length > 0 || filter.youtubeId || filter.from || filter.to ? true : false;

  const toggleTag = (tag: string) =>
    update({
      tags: filter.tags.some((t) => t.toLowerCase() === tag.toLowerCase())
        ? filter.tags.filter((t) => t.toLowerCase() !== tag.toLowerCase())
        : [...filter.tags, tag],
    });

  const describeFilter = () => {
    const parts: string[] = [];
    if (filter.youtubeId) parts.push(`video: ${videoById.get(filter.youtubeId)?.title ?? filter.youtubeId}`);
    if (filter.tags.length) parts.push(`tags: ${filter.tags.map((t) => `#${t}`).join(" ")}`);
    if (filter.query.trim()) parts.push(`search: “${filter.query.trim()}”`);
    if (filter.from || filter.to) parts.push(`added ${filter.from ?? "…"} to ${filter.to ?? "…"}`);
    return parts.length ? `Filtered by ${parts.join(", ")}` : "All moments";
  };

  const exportMarkdown = () => {
    const title = filter.youtubeId
      ? `${videoById.get(filter.youtubeId)?.title ?? "Video"} — notes`
      : "HighlightFlow library notes";
    const markdown = videosToMarkdown({
      title,
      subtitle: `${describeFilter()} · ${pluralize(results.length, "moment")} · exported ${new Date().toLocaleDateString()}`,
      videos: groupByVideo(results).map(({ youtubeId, moments: list }) => ({
        video: videoById.get(youtubeId) ?? { youtubeId, title: null, channelName: null, notes: "" },
        moments: list,
      })),
    });
    downloadTextFile(markdownFileName(title), markdown, "text/markdown");
  };

  const card = (m: LibraryMomentDTO, showVideo: boolean) => {
    const video = videoById.get(m.youtubeId);
    const bookmark = m.endTime === null;
    return (
      <li key={m.id} className="rounded-lg border bg-card p-3 shadow-sm">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <h3 className="text-sm font-medium">{m.title}</h3>
          {m.projects.length ? (
            <Link
              href={timeHref(m, m.startTime)}
              className="rounded bg-primary/10 px-1.5 font-mono text-xs text-primary hover:bg-primary/20"
              title={`Open “${m.projects[0]!.title}” at this time`}
            >
              {bookmark ? formatTime(m.startTime) : `${formatTime(m.startTime)}–${formatTime(clipEnd(m))}`}
            </Link>
          ) : (
            <a
              href={timeHref(m, m.startTime)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded bg-primary/10 px-1.5 font-mono text-xs text-primary hover:bg-primary/20"
              title="Open on YouTube at this time"
            >
              {bookmark ? formatTime(m.startTime) : `${formatTime(m.startTime)}–${formatTime(clipEnd(m))}`}
            </a>
          )}
          {bookmark && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Bookmark className="h-3 w-3" /> Bookmark
            </span>
          )}
          <a
            href={youtubeTimeUrl(m.youtubeId, m.startTime)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted-foreground hover:text-foreground"
            title="Open on YouTube at this time"
            aria-label={`Open “${m.title}” on YouTube`}
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <span className="ml-auto text-xs text-muted-foreground" title={new Date(m.createdAt).toLocaleString()}>
            Added {formatRelativeDate(m.createdAt)}
          </span>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {showVideo && (
            <button
              type="button"
              className="max-w-full truncate hover:text-foreground hover:underline"
              onClick={() => update({ youtubeId: m.youtubeId })}
              title="Show only this video"
            >
              {video?.title ?? m.youtubeId}
            </button>
          )}
          {m.projects.map((p) => (
            <Link key={p.id} href={`/project/${p.id}`} className="rounded border px-1.5 hover:border-primary hover:text-primary">
              {p.title}
            </Link>
          ))}
        </div>

        {m.notes && (
          <NoteMarkdown
            text={m.notes}
            className="mt-2"
            onSeek={(seconds) => {
              const href = timeHref(m, seconds);
              if (href.startsWith("/")) window.location.href = href;
              else window.open(href, "_blank", "noopener,noreferrer");
            }}
          />
        )}

        {m.tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {m.tags.map((tag) => (
              <button key={tag} type="button" onClick={() => toggleTag(tag)} title={`Filter by #${tag}`}>
                <Badge variant="outline" className="hover:border-primary hover:text-primary">
                  #{tag}
                </Badge>
              </button>
            ))}
          </div>
        )}
      </li>
    );
  };

  const today = daysAgo(0);
  const quickRange = (days: number | null) =>
    update(days === null ? { from: null, to: null } : { from: daysAgo(days), to: null });

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 lg:px-6">
          <Logo />
          <span className="text-muted-foreground/40" aria-hidden>
            /
          </span>
          <h1 className="text-sm font-medium">Library</h1>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="ghost" asChild>
              <Link href="/">
                <ArrowLeft />
                <span className="hidden sm:inline">Projects</span>
              </Link>
            </Button>
            <Button variant="outline" onClick={exportMarkdown} disabled={results.length === 0} title="Save what's shown as a Markdown file">
              <FileDown />
              Export notes (.md)
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 lg:px-6">
        <section aria-label="Filters" className="space-y-3 rounded-xl border bg-card/50 p-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={filter.query}
                onChange={(e) => update({ query: e.target.value })}
                placeholder="Search titles, notes, #tags"
                aria-label="Search moments"
                className="pl-8"
              />
            </div>
            <select
              value={filter.youtubeId ?? ""}
              onChange={(e) => update({ youtubeId: e.target.value || null })}
              aria-label="Video"
              className="h-9 rounded-md border bg-background px-2 text-sm sm:max-w-xs"
            >
              <option value="">All videos ({videosWithMoments.length})</option>
              {videosWithMoments.map((v) => (
                <option key={v.youtubeId} value={v.youtubeId}>
                  {v.title ?? v.youtubeId}
                </option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              aria-label="Order"
              className="h-9 rounded-md border bg-background px-2 text-sm"
            >
              <option value="newest">Newest first</option>
              <option value="video">By video, in time order</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-muted-foreground">Added:</span>
            {(
              [
                ["Any time", null],
                ["Last 7 days", 7],
                ["Last 30 days", 30],
              ] as const
            ).map(([label, days]) => {
              const active = days === null ? !filter.from && !filter.to : filter.from === daysAgo(days) && !filter.to;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => quickRange(days)}
                  className={cn("rounded-full border px-2 py-0.5", active && "border-primary text-primary")}
                >
                  {label}
                </button>
              );
            })}
            <label className="flex items-center gap-1 text-muted-foreground">
              from
              <input
                type="date"
                value={filter.from ?? ""}
                max={filter.to ?? today}
                onChange={(e) => update({ from: e.target.value || null })}
                className="h-7 rounded border bg-background px-1 text-foreground"
              />
            </label>
            <label className="flex items-center gap-1 text-muted-foreground">
              to
              <input
                type="date"
                value={filter.to ?? ""}
                min={filter.from ?? undefined}
                onChange={(e) => update({ to: e.target.value || null })}
                className="h-7 rounded border bg-background px-1 text-foreground"
              />
            </label>
          </div>

          {allTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 text-xs" aria-label="Tags">
              <span className="mr-1 text-muted-foreground">Tags:</span>
              {allTags.map(({ name, count }) => {
                const active = filter.tags.some((t) => t.toLowerCase() === name.toLowerCase());
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleTag(name)}
                    className={cn(
                      "rounded-full border px-2 py-0.5",
                      active ? "border-primary bg-primary/10 text-primary" : "hover:border-foreground/30",
                    )}
                  >
                    #{name} <span className="text-muted-foreground">{count}</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status" aria-live="polite">
          <span>
            {pluralize(results.length, "moment")}
            {filtered ? ` of ${moments.length}` : ""}
          </span>
          {filtered && (
            <button type="button" onClick={() => setFilter(EMPTY_FILTER)} className="inline-flex items-center gap-1 text-primary hover:underline">
              <X className="h-3.5 w-3.5" /> Clear filters
            </button>
          )}
        </div>

        {moments.length === 0 ? (
          <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
            No moments yet. Open a project, then press S/E/A to add highlights or B to drop a bookmark.
          </p>
        ) : results.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted-foreground">No moments match these filters.</p>
        ) : groups ? (
          <div className="space-y-6">
            {groups.map((g) => {
              const video = videoById.get(g.youtubeId);
              return (
                <section key={g.youtubeId} aria-label={video?.title ?? g.youtubeId} className="space-y-2">
                  <h2 className="text-sm font-semibold">
                    {video?.title ?? g.youtubeId}
                    {video?.channelName && <span className="font-normal text-muted-foreground"> · {video.channelName}</span>}
                  </h2>
                  {video?.notes.trim() && (
                    <details className="rounded-lg border bg-muted/30 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Video notes</summary>
                      <NoteMarkdown
                        text={video.notes}
                        className="mt-2"
                        onSeek={(s) => window.open(youtubeTimeUrl(g.youtubeId, s), "_blank", "noopener,noreferrer")}
                      />
                    </details>
                  )}
                  <ol className="space-y-2">{g.moments.map((m) => card(m, false))}</ol>
                </section>
              );
            })}
          </div>
        ) : (
          <ol className="space-y-2">{results.map((m) => card(m, true))}</ol>
        )}
      </main>
    </div>
  );
}
