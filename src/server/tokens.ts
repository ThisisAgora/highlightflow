import "server-only";
import { randomBytes } from "node:crypto";

/**
 * Unguessable, URL-safe identifier (128 bits by default).
 *
 * Without accounts, the project id (edit link) and share id (read-only link)
 * act as capability URLs, so they must not be predictable from one another —
 * which sequential/timestamp-based ids like cuid are.
 */
export function secureToken(bytes = 16): string {
  return randomBytes(bytes).toString("base64url");
}
