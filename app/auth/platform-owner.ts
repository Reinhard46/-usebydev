import type { DatabaseSync } from "node:sqlite";
import { platformOwnerRole } from "./platform-role";

// Re-read the verified role on every page request and before committing changes.
export function isPlatformOwner(db: DatabaseSync, actor: string) {
  const row = db.prepare('SELECT platformRole FROM "user" WHERE id=? AND emailVerified=1').get(actor);
  return row?.platformRole === platformOwnerRole;
}
