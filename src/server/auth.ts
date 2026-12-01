import "server-only";

/**
 * Authentication extension point.
 *
 * The MVP has no accounts: projects are unowned (`ownerId = null`) and the
 * unguessable project id in /project/[id] acts as the edit capability, while
 * the separate `shareId` is the read-only capability.
 *
 * To add Clerk:   `const { userId } = await auth(); return userId ? { id: userId } : null;`
 * To add Auth.js: `const session = await auth(); return session?.user?.id ? { id: session.user.id } : null;`
 *
 * Everything else (project creation, edit checks, listing) already routes
 * through these two functions.
 */
export interface SessionUser {
  id: string;
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  return null;
}

export function canEditProject(project: { ownerId: string | null }, user: SessionUser | null): boolean {
  if (!project.ownerId) return true;
  return user?.id === project.ownerId;
}
