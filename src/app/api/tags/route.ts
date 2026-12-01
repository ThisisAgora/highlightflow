import { NextResponse } from "next/server";
import { withErrorHandling } from "@/server/http";
import { listTags } from "@/server/projects";

export const dynamic = "force-dynamic";

/** GET /api/tags — every tag in the library with its use count, most used first. */
export const GET = withErrorHandling(async () => NextResponse.json(await listTags()));
