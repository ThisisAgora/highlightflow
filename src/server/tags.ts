import type { Prisma } from "@prisma/client";

/**
 * Library-wide tags. A tag is matched case-insensitively by its key; the name
 * keeps the spelling it was first created with.
 *
 * Only ASCII letters are lower-cased — the same as SQLite's lower(), which the
 * Phase 2 migration used to build keys from existing tags. Keep them in step.
 */
export function tagKey(name: string): string {
  return name.trim().replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/** Replaces a moment's tags with `names` (already validated and de-duplicated). */
export async function setMomentTags(tx: Prisma.TransactionClient, momentId: string, names: readonly string[]) {
  await tx.momentTag.deleteMany({ where: { momentId } });
  const seen = new Set<string>();
  for (const raw of names) {
    const name = raw.trim();
    const key = tagKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const tag = await tx.tag.upsert({ where: { key }, update: {}, create: { name, key } });
    await tx.momentTag.create({ data: { momentId, tagId: tag.id } });
  }
}

/** Removes tags no moment uses any more. */
export async function deleteUnusedTags(tx: Prisma.TransactionClient) {
  await tx.tag.deleteMany({ where: { moments: { none: {} } } });
}
