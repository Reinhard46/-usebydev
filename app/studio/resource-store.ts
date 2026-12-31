import type { DatabaseSync } from "node:sqlite";
import { atomic } from "./database";
import { field, identifier, Issue, record } from "./model";
import { fileType, maxFile, type Resource } from "./resources";

function optional(value: unknown, max: number) {
  return value == null || value === "" ? "" : field(value, max);
}

function color(input: unknown) {
  const value = field(input, 7, "brand colour");
  if (!/^#[\da-f]{6}$/i.test(value)) throw new Issue("Use a six-digit hex colour.");
  return value;
}

// Binary contents are fetched for the selected file only. The index never includes originals.
export function resources(db: DatabaseSync, owner: string, input: Record<string, unknown>) {
  const rows = () =>
    db
      .prepare("SELECT metadata FROM workspace_resources WHERE owner=? ORDER BY updated DESC,id")
      .all(owner)
      .map((row) => JSON.parse(String(row.metadata)) as Resource);
  if (input.action === "resources") return rows();
  if (input.action === "readResource") {
    const row = db
      .prepare("SELECT contents FROM workspace_resources WHERE owner=? AND id=? AND contents IS NOT NULL")
      .get(owner, identifier(input.id));
    if (!row) throw new Issue("File unavailable. Refresh the library.", 404);
    return { data: Buffer.from(row.contents as Uint8Array).toString("base64") };
  }
  const data = record(input.item);
  const id = identifier(data.id);
  return atomic(db, () => {
    const list = rows();
    const old = list.find((item) => item.id === id);
    if (data.version !== (old?.version ?? 0) || (old && old.kind !== data.kind))
      throw new Issue("This item changed. Refresh before editing it again.", 409);
    if (input.action === "deleteResource") {
      if (!old) throw new Issue("Already removed. Refresh the list.", 409);
      if (list.some((item) => item.logo === id)) throw new Issue("Remove this logo from its brand kits first.");
      db.prepare("DELETE FROM workspace_resources WHERE owner=? AND id=?").run(owner, id);
      return { id };
    }
    if (
      input.action !== "saveResource" ||
      !["asset", "prompt", "brand"].includes(String(data.kind)) ||
      typeof data.kind !== "string"
    )
      throw new Issue("Choose a library.");
    if (!old && list.length >= 250) throw new Issue("Library full. Remove unused items to add more.", 413);
    const item: Resource = {
      id,
      kind: data.kind as Resource["kind"],
      version: (old?.version ?? 0) + 1,
      name: field(data.name, 120, "name"),
      folder: optional(data.folder, 60),
      favorite: data.favorite === true,
      text: "",
    };
    let contents: Buffer | null = null;
    if (item.kind === "asset") {
      if (old) item.file = old.file;
      else {
        const file = record(data.file);
        const filename = field(file.filename, 180, "file name");
        const type = fileType(filename);
        if (!type || /[\/\\\u0000-\u001f]/.test(filename) || typeof input.data !== "string")
          throw new Issue("Choose a supported file.");
        contents = Buffer.from(input.data, "base64");
        if (!contents.length || contents.length > maxFile || contents.toString("base64") !== input.data)
          throw new Issue("Choose a non-empty file up to 4 MB.");
        if (list.reduce((n, r) => n + (r.file?.size ?? 0), 0) + contents.length > 50 * 1024 * 1024)
          throw new Issue("The 50 MB file library is full. Remove unused files first.", 413);
        const thumbnail = optional(file.thumbnail, 12000);
        if (thumbnail && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(thumbnail))
          throw new Issue("Invalid thumbnail.");
        item.file = { filename, type, size: contents.length, thumbnail };
      }
    } else if (item.kind === "prompt") {
      item.text = field(data.text, 4000, "prompt");
    } else {
      item.text = optional(data.text, 800);
      item.primary = color(data.primary);
      item.secondary = color(data.secondary);
      item.typography = optional(data.typography, 120);
      item.style = optional(data.style, 200);
      item.tone = optional(data.tone, 200);
      if (data.logo) {
        item.logo = identifier(data.logo);
        if (!list.some((r) => r.id === item.logo && r.file?.type.startsWith("image/")))
          throw new Issue("Choose an image from your asset library.");
      }
    }
    db.prepare(
      `INSERT INTO workspace_resources(owner,id,metadata,contents,updated) VALUES (?,?,?,?,?)
      ON CONFLICT(owner,id) DO UPDATE SET metadata=excluded.metadata,updated=excluded.updated`,
    ).run(owner, id, JSON.stringify(item), contents, Date.now());
    return item;
  });
}
