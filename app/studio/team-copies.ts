import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { parseWebsiteFiles } from "../projects/website-code-data";
import { field, identifier, Issue } from "./model";

// A team revision contains only the validated website files. Neither participant
// can write directly to the other person's local project, chat or deployments.
export function teamCopies(db: DatabaseSync, actor: string, data: Record<string, unknown>) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS studio_team_copies (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      editor TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
      source TEXT NOT NULL, title TEXT NOT NULL, files TEXT NOT NULL,
      version INTEGER NOT NULL, updated INTEGER NOT NULL,
      UNIQUE (owner, source, editor)
    );
    CREATE INDEX IF NOT EXISTS studio_copies_by_editor ON studio_team_copies(editor);
  `);
  if (data.action === "teamCopies") {
    return db.prepare(`SELECT c.id,c.title,c.version,c.updated,c.owner=? AS owned,other.email AS teammate
      FROM studio_team_copies c JOIN user other ON other.id=CASE WHEN c.owner=? THEN c.editor ELSE c.owner END
      WHERE c.owner=? OR c.editor=? ORDER BY c.updated DESC`).all(actor, actor, actor, actor);
  }
  if (data.action === "teamStart") {
    const email = field(data.email, 254, "teammate email").toLowerCase();
    const editor = db.prepare("SELECT id FROM user WHERE lower(email)=? AND emailVerified=1").get(email)?.id;
    if (typeof editor !== "string" || editor === actor) throw new Issue("Choose another verified UseByDev account.");
    const id = randomUUID();
    const created = db.prepare(`INSERT INTO studio_team_copies (id,owner,editor,source,title,files,version,updated)
      SELECT ?,?,?,?,?,?,1,? WHERE (SELECT count(*) FROM studio_team_copies WHERE owner=?) < 20
      ON CONFLICT(owner,source,editor) DO NOTHING`).run(id, actor, editor, identifier(data.source),
        field(data.title, 160, "project title"), serializedFiles(data.files), Date.now(), actor);
    if (!created.changes) throw new Issue("Already shared with this teammate or sharing limit reached. Check Shared projects.", 409);
    return { id, version: 1 };
  }

  const id = identifier(data.id);
  if (data.action === "teamCopy") {
    const copy = db.prepare("SELECT title,files,version FROM studio_team_copies WHERE id=? AND (owner=? OR editor=?)").get(id,actor,actor);
    if (!copy) throw new Issue("This shared project is unavailable.", 404);
    return { id, title: copy.title, version: copy.version, files: JSON.parse(String(copy.files)) };
  }
  if (data.action === "teamEnd") {
    const deleted = db.prepare("DELETE FROM studio_team_copies WHERE id=? AND (owner=? OR editor=?)").run(id,actor,actor);
    if (!deleted.changes) throw new Issue("This shared project is unavailable.", 404);
    return { ended: true };
  }
  if (data.action !== "teamUpdate" || typeof data.version !== "number" || !Number.isSafeInteger(data.version))
    throw new Issue("Invalid team revision.");
  const updated = db.prepare(`UPDATE studio_team_copies SET files=?,version=version+1,updated=?
    WHERE id=? AND version=? AND (owner=? OR editor=?)`).run(serializedFiles(data.files), Date.now(), id, data.version, actor, actor);
  if (!updated.changes && !db.prepare("SELECT id FROM studio_team_copies WHERE id=? AND (owner=? OR editor=?)").get(id,actor,actor))
    throw new Issue("This shared project is unavailable.", 404);
  if (!updated.changes) throw new Issue("A newer version exists. Open it from Shared projects in Build. Your local edits are safe.", 409);
  return { id, version: data.version + 1 };
}

function serializedFiles(data: unknown) {
  const files = parseWebsiteFiles(data);
  if (!files) throw new Issue("Check the saved website files before sharing.");
  return JSON.stringify(files);
}
