"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink, FileText, Lock, NotebookText } from "lucide-react";
import { markdownFileName, projectToMarkdown } from "@/lib/markdown-export";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  buildExportFile,
  downloadTextFile,
  exportFileName,
  formatTimestampList,
} from "@/lib/export-format";
import type { EditableHighlight } from "@/types";

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Desktop builds have no public server, so the share link is hidden. */
  showLink: boolean;
  shareId: string;
  title: string;
  description: string;
  videoNotes: string;
  youtubeId: string;
  videoTitle: string | null;
  channelName: string | null;
  durationSeconds: number | null;
  highlights: EditableHighlight[];
}

export function sharePath(shareId: string) {
  return `/highlight/project/${shareId}`;
}

function useCopied() {
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(id);
  }, [copied]);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      toast.error("Couldn't access the clipboard.");
    }
  };
  return { copied, copy };
}

export function ShareDialog({ open, onOpenChange, showLink, shareId, ...source }: ShareDialogProps) {
  const [url, setUrl] = useState(sharePath(shareId));
  const { copied, copy } = useCopied();

  useEffect(() => {
    setUrl(`${window.location.origin}${sharePath(shareId)}`);
  }, [shareId]);

  const timestampList = formatTimestampList(source);
  const empty = source.highlights.length === 0;

  const exportFile = () => {
    downloadTextFile(exportFileName(source.title), JSON.stringify(buildExportFile(source), null, 2));
  };

  const exportMarkdown = () => {
    const markdown = projectToMarkdown({
      title: source.title,
      description: source.description,
      video: {
        youtubeId: source.youtubeId,
        title: source.videoTitle,
        channelName: source.channelName,
        notes: source.videoNotes,
      },
      moments: source.highlights,
    });
    downloadTextFile(markdownFileName(source.title), markdown, "text/markdown");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{showLink ? "Share highlights" : "Export & share"}</DialogTitle>
          <DialogDescription>
            {showLink
              ? "Anyone with this link can watch and play your highlights. They can't edit them."
              : "Send your highlights to someone else. Only timestamps are shared; the video stays on YouTube."}
          </DialogDescription>
        </DialogHeader>

        {showLink && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input value={url} readOnly onFocus={(e) => e.currentTarget.select()} aria-label="Share link" className="font-mono text-xs" />
              <Button onClick={() => copy("link", url)} variant="secondary" className="shrink-0">
                {copied === "link" ? <Check /> : <Copy />}
                {copied === "link" ? "Copied" : "Copy"}
              </Button>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Lock className="h-3 w-3" />
              Read-only link. Your editor URL stays private.
            </p>
          </div>
        )}

        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={exportFile}
            disabled={empty}
            className="flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
          >
            <Download className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              <span className="block text-sm font-medium">Export file</span>
              <span className="block text-xs text-muted-foreground">
                A .highlights.json file anyone with HighlightFlow can import.
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => copy("list", timestampList)}
            disabled={empty}
            className="flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
          >
            {copied === "list" ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            ) : (
              <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            )}
            <span>
              <span className="block text-sm font-medium">{copied === "list" ? "Copied!" : "Copy timestamp list"}</span>
              <span className="block text-xs text-muted-foreground">
                Plain text with clickable YouTube links, for email or chat.
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={exportMarkdown}
            disabled={empty && !source.videoNotes.trim() && !source.description.trim()}
            className="flex items-start gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-50 sm:col-span-2"
          >
            <NotebookText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              <span className="block text-sm font-medium">Export notes (.md)</span>
              <span className="block text-xs text-muted-foreground">
                A Markdown file with your video notes and every highlight&apos;s notes, with timestamped YouTube links.
                Opens in OneNote, Notion, Obsidian or Word.
              </span>
            </span>
          </button>
        </div>

        {showLink && (
          <DialogFooter>
            <Button variant="outline" asChild>
              <a href={url} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
                Open link
              </a>
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
