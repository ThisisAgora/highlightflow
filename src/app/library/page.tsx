import type { Metadata } from "next";
import { LibraryView } from "@/components/library/library-view";
import { getLibraryView } from "@/server/projects";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Library", robots: { index: false, follow: false } };

/** Every moment across every video, filterable by tag, video and date. */
export default async function LibraryPage() {
  const { moments, videos } = await getLibraryView();
  return <LibraryView moments={moments} videos={videos} />;
}
