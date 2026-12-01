import Link from "next/link";
import { Bookmark, Library, Play, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExportLibraryButton } from "@/components/home/export-library-button";
import { ImportButton } from "@/components/home/import-button";
import { NewProjectForm } from "@/components/home/new-project-form";
import { ProjectCard } from "@/components/home/project-card";
import { Logo } from "@/components/logo";
import { Kbd } from "@/components/ui/kbd";
import { listProjects } from "@/server/projects";
import { isDesktop } from "@/server/runtime";

export const dynamic = "force-dynamic";

const STEPS = [
  {
    icon: Bookmark,
    title: "Mark moments",
    body: (
      <>
        Press <Kbd>S</Kbd> and <Kbd>E</Kbd> to bookmark the start and end of anything worth keeping.
      </>
    ),
  },
  {
    icon: Play,
    title: "Play the reel",
    body: "Highlights play back-to-back in one seamless stream, straight from YouTube.",
  },
  {
    icon: Share2,
    title: "Share it",
    body: "Export a file or a list of timestamp links. Nothing is re-uploaded.",
  },
];

export default async function HomePage() {
  const [projects, desktop] = [await listProjects(), isDesktop()];
  const compact = desktop && projects.length > 0;

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 lg:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          {projects.length > 0 && (
            <Button variant="ghost" asChild>
              <Link href="/library" title="Every moment across all your videos, with filters">
                <Library />
                Library
              </Link>
            </Button>
          )}
          {projects.length > 0 && <ExportLibraryButton />}
          <ImportButton />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-24 lg:px-6">
        {compact ? (
          <section className="mx-auto max-w-2xl pt-8">
            <h1 className="mb-3 text-lg font-semibold tracking-tight">New highlight project</h1>
            <NewProjectForm />
          </section>
        ) : (
          <>
            <section className="mx-auto flex max-w-2xl flex-col items-center pt-12 text-center sm:pt-20">
              <span className="mb-4 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground shadow-sm">
                Timestamps only · nothing downloaded
              </span>
              <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl">
                Turn any YouTube video into a highlight reel
              </h1>
              <p className="mt-4 max-w-xl text-balance text-muted-foreground sm:text-lg">
                Bookmark the moments that matter, then play them back as one virtual edit. The original video stays on
                YouTube.
              </p>
              <div className="mt-8 w-full">
                <NewProjectForm />
              </div>
            </section>

            <section className="mx-auto mt-16 grid max-w-4xl gap-4 sm:grid-cols-3">
              {STEPS.map(({ icon: Icon, title, body }) => (
                <div key={title} className="rounded-xl border bg-card/50 p-4">
                  <Icon className="h-5 w-5 text-primary" />
                  <h2 className="mt-3 text-sm font-semibold">{title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
                </div>
              ))}
            </section>
          </>
        )}

        {projects.length > 0 && (
          <section className={compact ? "mt-10" : "mt-20"} aria-labelledby="library-heading">
            <h2 id="library-heading" className="mb-4 text-sm font-semibold text-muted-foreground">
              {desktop ? `Your projects · ${projects.length}` : "Recent projects"}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {projects.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
