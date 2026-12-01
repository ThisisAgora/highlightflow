import { NextResponse } from "next/server";
import { prisma } from "@/server/db";
import { HttpError, withErrorHandling } from "@/server/http";
import { backupDatabase, backupDir } from "@/server/sqlite-backup";

/** POST /api/backup — File → Back Up Now in the desktop app. Returns { file }. */
export const POST = withErrorHandling(async () => {
  if (!backupDir()) throw new HttpError(404, "Backups are only available in the desktop app");
  const file = await backupDatabase(prisma, "manual");
  return NextResponse.json({ file }, { status: 201 });
});
