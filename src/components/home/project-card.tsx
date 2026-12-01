import Image from "next/image";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { formatTime } from "@/lib/time";
import { formatRelativeDate, pluralize } from "@/lib/utils";
import { youTubeThumbnailUrl } from "@/lib/youtube/parse";
import type { ProjectSummaryDTO } from "@/types";
import { DeleteProjectButton } from "./delete-project-button";

export function ProjectCard({ project }: { project: ProjectSummaryDTO }) {
  return (
    <div className="group relative">
      <Link
        href={`/project/${project.id}`}
        className="block overflow-hidden rounded-xl border bg-card shadow-sm outline-none transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="relative aspect-video bg-muted">
          <Image
            src={project.thumbnailUrl ?? youTubeThumbnailUrl(project.youtubeId)}
            alt=""
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
          {project.durationSeconds && (
            <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[11px] text-white">
              {formatTime(project.durationSeconds)}
            </span>
          )}
        </div>
        <div className="space-y-1 p-3">
          <h3 className="line-clamp-2 text-sm font-medium leading-snug group-hover:text-primary">{project.title}</h3>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Bookmark className="h-3 w-3" />
            {pluralize(project.highlightCount, "highlight")}
            <span aria-hidden>·</span>
            {formatRelativeDate(project.updatedAt)}
          </p>
        </div>
      </Link>
      <DeleteProjectButton
        id={project.id}
        title={project.title}
        className="absolute right-2 top-2 opacity-0 focus-visible:opacity-100 group-hover:opacity-100"
      />
    </div>
  );
}
