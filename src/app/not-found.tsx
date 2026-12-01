import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-sm space-y-4 text-center">
        <LogoMark className="mx-auto h-10 w-10" />
        <h1 className="text-xl font-semibold tracking-tight">Nothing here</h1>
        <p className="text-sm text-muted-foreground">
          This project doesn&apos;t exist, or the link is incomplete. Double-check the URL you were given.
        </p>
        <Button asChild>
          <Link href="/">Back to HighlightFlow</Link>
        </Button>
      </div>
    </main>
  );
}
