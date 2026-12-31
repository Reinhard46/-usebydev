import { useEffect, useRef, useState } from "react";
import { Bookmark, Download, File as FileIcon, Pencil, Plus, RefreshCw, Star, Trash2, Upload } from "lucide-react";
import { call, failure } from "../studio/client";
import { Issue } from "../studio/model";
import { brandBrief, fileTypes, type Resource } from "../studio/resources";
import AppSelect from "../ui/app-select";
import { assetFile, prepareAsset, referenceImage } from "./asset-files";
import { readBriefText } from "./brief-text";
import type { BriefImage } from "./brief-images";
import { downloadFile } from "./project-data";
import type { Tool } from "./build-navigation";
import { BenchDialog } from "./bench-dialog";

const kinds = { "Asset library": "asset", "Brand kit": "brand", "Saved prompts": "prompt" } as const;
const titles = { asset: "asset", brand: "brand kit", prompt: "prompt" };
const accept = Object.keys(fileTypes)
  .map((ext) => "." + ext)
  .join(",");
function blank(kind: Resource["kind"]): Resource {
  return {
    id: crypto.randomUUID(),
    version: 0,
    name: "",
    text: "",
    kind,
    folder: "",
    favorite: false,
    primary: "#215EEA",
    secondary: "#13B9CB",
  };
}
function Preview({ item, items }: { item: Resource; items: Resource[] }) {
  const image = (item.kind === "brand" ? items.find((r) => r.id === item.logo) : item)?.file?.thumbnail;
  if (image) return <img className="bench-thumb" src={image} alt="" width={50} height={50} />;
  return (
    <span className="bench-thumb">
      {item.kind === "brand" ? (
        <span
          className="bench-swatches"
          style={{ background: "linear-gradient(125deg," + item.primary + " 50%," + item.secondary + " 50%)" }}
        />
      ) : item.kind === "prompt" ? (
        <Bookmark size={21} />
      ) : (
        <FileIcon size={21} />
      )}
    </span>
  );
}

type Props = {
  user: string;
  tool: Tool;
  brief: string;
  close: () => void;
  useInBuild: (text: string, photo?: BriefImage) => string;
  onMedia?: (file: File) => void;
  source?: File;
  saved?: () => void;
};
export default function ResourcePicker({ user, tool, brief, close, useInBuild, onMedia, source, saved }: Props) {
  const kind = kinds[tool];
  const [items, setItems] = useState<Resource[]>();
  const [edit, setEdit] = useState<Resource | undefined>(() =>
    source ? { ...blank("asset"), name: source.name.slice(0, 120) } : undefined,
  );
  const [remove, confirm] = useState<Resource>();
  const [file, pickFile] = useState<File | undefined>(source);
  const [search, query] = useState("");
  const [folder, filter] = useState("");
  const [starred, stars] = useState(false);
  const [status, note] = useState("");
  const [busy, wait] = useState(false);
  const request = useRef<AbortController>(null);
  const field = useRef<HTMLInputElement>(null);
  const returnTo = useRef<HTMLElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const entries = items ?? [];
  const list = entries.filter((r) => r.kind === kind);
  const folders = [...new Set(list.map((r) => r.folder).filter(Boolean))].sort();
  const active = folders.includes(folder) ? folder : "";
  const filtered = list.filter(
    (item) =>
      (!active || item.folder === active) &&
      (!starred || item.favorite) &&
      (!onMedia || item.file?.type.startsWith("image/") || item.file?.type.startsWith("video/")) &&
      [item.name, item.folder, item.text, item.file?.filename]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const assets = entries.filter((item) => item.file?.type.startsWith("image/"));
  const bytes = entries.reduce((n, r) => n + (r.file?.size ?? 0), 0);
  function stop() {
    request.current?.abort();
    request.current = null;
  }
  async function perform(fn: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return;
    const task = new AbortController();
    request.current = task;
    wait(true);
    note("");
    try {
      await fn(task.signal);
    } catch (e) {
      if (!task.signal.aborted) note(failure(e));
    } finally {
      if (request.current === task) {
        request.current = null;
        wait(false);
      }
    }
  }
  function refresh() {
    void perform(async (signal) => {
      const rows = await call<Resource[]>(user, "resources", {}, signal);
      if (!signal.aborted) setItems(rows);
    });
  }
  useEffect(() => {
    if (!source) refresh();
    return stop;
  }, []);
  function modify(item: Resource, selected?: File) {
    returnTo.current = document.activeElement as HTMLElement;
    setEdit(item);
    pickFile(selected);
    note("");
  }
  function back() {
    if (source) {
      close();
      return;
    }
    setEdit(undefined);
    confirm(undefined);
    pickFile(undefined);
    note("");
    requestAnimationFrame(() => {
      const target = returnTo.current;
      (target?.isConnected ? target : field.current)?.focus({ preventScroll: true });
    });
  }
  function dismiss() {
    stop();
    wait(false);
    if (edit || remove) back();
    else close();
  }
  function save(item: Resource, selected?: File, quick = false) {
    void perform(async (signal) => {
      const upload = selected ? await prepareAsset(selected) : undefined;
      if (signal.aborted) return;
      const result = await call<Resource>(
        user,
        "saveResource",
        { item: upload ? { ...item, file: upload.file } : item, data: upload?.data },
        signal,
      );
      if (signal.aborted) return;
      if (source) {
        saved?.();
        close();
        return;
      }
      setItems((current) =>
        item.version ? current?.map((r) => (r.id === result.id ? result : r)) : [result, ...(current ?? [])],
      );
      if (!quick) {
        back();
        filter("");
        query("");
        stars(false);
      }
      note(
        quick ? (result.favorite ? "Added to favourites." : "Removed from favourites.") : "Saved to your account.",
      );
    });
  }
  function deleteItem(item: Resource) {
    void perform(async (signal) => {
      await call(user, "deleteResource", { item }, signal);
      if (signal.aborted) return;
      setItems((current) => current?.filter((r) => r.id !== item.id));
      back();
      note("Removed from your library.");
    });
  }
  function use(item: Resource, download = false) {
    void perform(async (signal) => {
      let text = item.kind === "brand" ? brandBrief(item) : item.text;
      let image: BriefImage | undefined;
      const resource = item.logo ? assets.find((r) => r.id === item.logo) : item;
      if (!resource) throw new Issue("Your logo changed. Refresh the library first.");
      if (resource.file) {
        const file = await assetFile(user, resource, signal);
        if (signal.aborted) return;
        if (download) {
          downloadFile(file, file.name);
          return;
        }
        if (onMedia) {
          if (file.type.startsWith("video/") && file.size > 180 * 1024)
            throw new Issue("Choose a clip up to 180 KB for the project editor.");
          onMedia(file);
          return;
        }
        if (file.type.startsWith("image/")) image = await referenceImage(file);
        else if (file.type.startsWith("text/")) {
          try {
            text = await readBriefText(file);
          } catch {
            throw new Issue("Use a non-empty text file of up to 4,000 characters for the brief.");
          }
        } else if (file.type.startsWith("font/"))
          text = "Use " + item.name + " for the typography. Use a system fallback if the font is unavailable.";
      }
      if (!signal.aborted) note(useInBuild(text, image));
    });
  }
  const isAsset = kind === "asset",
    isBrand = kind === "brand";
  const form = !!edit || !!remove;
  const title = edit
    ? (edit.version ? "Edit " : "New ") + titles[kind]
    : remove
      ? "Remove " + titles[kind] + "?"
      : tool;
  return (
    <BenchDialog title={title} close={dismiss} busy={busy} small={!!remove}>
      <div hidden={form}>
        <div className="bench-actions bench-top">
          <input
            data-initial
            type="search"
            ref={field}
            placeholder={"Search " + tool.toLowerCase()}
            aria-label={"Search " + tool.toLowerCase()}
            value={search}
            onChange={(e) => query(e.target.value)}
          />
          <button
            type="button"
            aria-disabled={busy}
            aria-label="Refresh library"
            title="Refresh library"
            onClick={refresh}
          >
            <RefreshCw size={16} />
          </button>
          {items && !onMedia && (
            <button
              type="button"
              className="primary-tool"
              disabled={busy}
              onClick={() => {
                if (isAsset) upload.current?.click();
                else
                  modify({ ...blank(kind), folder: active, text: kind === "prompt" ? brief.slice(0, 4000) : "" });
              }}
            >
              {isAsset ? <Upload size={16} /> : <Plus size={16} />}
              {isAsset ? "Upload file" : "New " + titles[kind]}
            </button>
          )}
          <input
            hidden
            type="file"
            ref={upload}
            accept={accept}
            onChange={(e) => {
              const next = e.target.files?.[0];
              e.target.value = "";
              if (next) modify({ ...blank("asset"), folder: active, name: next.name.slice(0, 120) }, next);
            }}
          />
        </div>
        {isAsset && (
          <p>
            {onMedia
              ? "Select an image or a short video (up to 180 KB) to copy into this project."
              : "Photos, SVG, video, fonts, PDF, TXT or Markdown. Up to 4 MB per file."}{" "}
            {items && (bytes / 1048576).toFixed(1) + " of 50 MB used."}
          </p>
        )}
        {isBrand && <p>Apply colours, fonts and writing style to the brief. Add logos in Asset library first.</p>}
        {kind === "prompt" && <p>Save a reusable instruction or add one to your current brief.</p>}
        {items && (
          <div className="bench-actions">
            <AppSelect
              label="Library folder"
              value={active}
              options={[{ value: "", label: "All folders" }, ...folders.map((value) => ({ value, label: value }))]}
              onChange={filter}
            />
            <button aria-pressed={starred} onClick={() => stars(!starred)}>
              <Star size={15} />
              Favorites
            </button>
          </div>
        )}
      </div>
      {edit && (
        <ResourceForm
          key={edit.id}
          item={edit}
          assets={assets}
          file={file}
          busy={busy}
          cancel={back}
          save={save}
        />
      )}
      {remove && (
        <>
          <p>Remove “{remove.name}” from your account? Existing project copies will stay as they are.</p>
          <div className="bench-actions">
            <button disabled={busy} onClick={back}>
              Cancel
            </button>
            <button disabled={busy} className="danger-tool" onClick={() => deleteItem(remove)}>
              Remove permanently
            </button>
          </div>
        </>
      )}
      <p role="status">{busy ? "Working…" : status}</p>
      <div hidden={form}>
        {!items && !busy && <button onClick={refresh}>Retry</button>}
        {items && !filtered.length && (
          <p className="bench-empty">
            {list.length
              ? "No matches. Try a different search or folder."
              : isAsset
                ? "Your asset library is empty."
                : isBrand
                  ? "Create a brand kit for each business you work with."
                  : "Save your first prompt to use it across projects."}
          </p>
        )}
        {filtered.map((item) => {
          const type = item.file?.type ?? "";
          const supported = !isAsset || /^(image|text|font)\//.test(type);
          return (
            <article key={item.id} className="resource-row">
              <Preview item={item} items={entries} />
              <div>
                <h3>{item.name}</h3>
                <p>
                  {[
                    item.folder,
                    item.file
                      ? item.file.filename + " · " + Math.ceil(item.file.size / 1024) + " KB"
                      : item.text || item.typography,
                  ]
                    .filter(Boolean)
                    .join(" / ")}
                </p>
                {item.kind === "brand" && (
                  <small>
                    {item.primary} · {item.secondary} · {item.typography}
                  </small>
                )}
                {item.file && !supported && !onMedia && (
                  <small>
                    {type.startsWith("video/")
                      ? "Add short clips in the project Media library."
                      : "Download to use this document."}
                  </small>
                )}
              </div>
              <div className="bench-actions">
                {!onMedia && (
                  <>
                    <button
                      disabled={busy}
                      title="Favorite"
                      aria-pressed={item.favorite}
                      aria-label={"Favorite " + item.name}
                      onClick={() => save({ ...item, favorite: !item.favorite }, undefined, true)}
                    >
                      <Star size={16} fill={item.favorite ? "currentColor" : "none"} />
                    </button>
                    {item.file && (
                      <button
                        disabled={busy}
                        title="Download"
                        aria-label={"Download " + item.name}
                        onClick={() => use(item, true)}
                      >
                        <Download size={16} />
                      </button>
                    )}
                    <button
                      disabled={busy}
                      title="Edit"
                      aria-label={"Edit " + item.name}
                      onClick={() => modify(item)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      disabled={busy}
                      title="Remove"
                      aria-label={"Remove " + item.name}
                      onClick={(e) => {
                        returnTo.current = e.currentTarget;
                        confirm(item);
                        note("");
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
                {(supported || onMedia) && (
                  <button disabled={busy} onClick={() => use(item)} className="primary-tool">
                    {onMedia
                      ? "Use in project"
                      : isBrand
                        ? "Use brand kit"
                        : type.startsWith("image/")
                          ? "Attach image"
                          : type.startsWith("font/")
                            ? "Use font name"
                            : "Add to brief"}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </BenchDialog>
  );
}

function ResourceForm({
  item,
  assets,
  file,
  busy,
  cancel,
  save,
}: {
  item: Resource;
  assets: Resource[];
  file?: File;
  busy: boolean;
  cancel: () => void;
  save: (item: Resource, file?: File) => void;
}) {
  const [draft, change] = useState(item);
  const name = useRef<HTMLInputElement>(null);
  useEffect(() => name.current?.focus({ preventScroll: true }), []);
  const patch = (fields: Partial<Resource>) => change((d) => ({ ...d, ...fields }));
  const brand = draft.kind === "brand";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(draft, file);
      }}
    >
      <fieldset disabled={busy} className="resource-edit">
        {file && (
          <p>
            {file.name} · {Math.ceil(file.size / 1024)} KB
          </p>
        )}
        <div className="bench-fields">
          <label>
            {brand ? "Business name" : "Name"}
            <input
              ref={name}
              required
              maxLength={120}
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <label>
            Folder
            <input
              maxLength={60}
              value={draft.folder}
              placeholder="Optional"
              onChange={(e) => patch({ folder: e.target.value })}
            />
          </label>
        </div>
        {draft.kind !== "asset" && (
          <label>
            {brand ? "Business description" : "Prompt"}
            <textarea
              aria-label={brand ? "Business description" : "Prompt"}
              required={!brand}
              maxLength={brand ? 800 : 4000}
              rows={brand ? 3 : 7}
              value={draft.text}
              onChange={(e) => patch({ text: e.target.value })}
            />
          </label>
        )}
        {brand && (
          <>
            <div className="bench-fields">
              {(["primary", "secondary"] as const).map((key) => (
                <label key={key}>
                  {key === "primary" ? "Primary colour" : "Accent colour"}
                  <div className="brand-hex">
                    <span
                      aria-hidden
                      style={{
                        backgroundColor: /^#[a-f0-9]{6}$/i.test(draft[key] ?? "") ? draft[key] : "transparent",
                      }}
                    />
                    <input
                      required
                      pattern="#[a-fA-F0-9]{6}"
                      maxLength={7}
                      placeholder="#215EEA"
                      title="Six-digit hex colour, e.g. #215EEA"
                      value={draft[key]}
                      onChange={(e) => patch({ [key]: e.target.value })}
                    />
                  </div>
                </label>
              ))}
            </div>
            <div className="bench-fields">
              <label>
                Typography
                <input
                  maxLength={120}
                  placeholder="e.g. Inter"
                  value={draft.typography ?? ""}
                  onChange={(e) => patch({ typography: e.target.value })}
                />
              </label>
              <div>
                Logo from Asset library
                <AppSelect
                  label="Logo from Asset library"
                  value={draft.logo ?? ""}
                  disabled={busy}
                  options={[
                    { value: "", label: "No logo" },
                    ...assets.map((r) => ({ value: r.id, label: r.name })),
                  ]}
                  onChange={(v) => patch({ logo: v })}
                />
              </div>
              <label>
                Visual style
                <input
                  maxLength={200}
                  placeholder="e.g. Warm and minimal"
                  value={draft.style ?? ""}
                  onChange={(e) => patch({ style: e.target.value })}
                />
              </label>
              <label>
                Writing style
                <input
                  maxLength={200}
                  placeholder="e.g. Friendly and clear"
                  value={draft.tone ?? ""}
                  onChange={(e) => patch({ tone: e.target.value })}
                />
              </label>
            </div>
          </>
        )}
        <div className="bench-actions">
          <button type="button" onClick={cancel}>
            Cancel
          </button>
          <button
            disabled={!draft.name.trim() || (draft.kind === "prompt" && !draft.text.trim())}
            className="primary-tool"
          >
            Save {titles[draft.kind]}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
