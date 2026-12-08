import { useEffect, useRef, useState } from "react";
import type { FormEvent, RefObject } from "react";
import { createPortal } from "react-dom";
import { ArrowDownToLine, Check, Copy, FileCode, FileImage, FolderOpen, Monitor, Pencil, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { openSearchPanel } from "@codemirror/search";
import type { SearchQuery } from "@codemirror/search";
import { ChangeSet, Text } from "@codemirror/state";
import type { ChangeSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { SiteContent } from "../site-content";
import { isWebsiteTextPath, maxWebsiteCodeBytes, parseWebsiteFiles, sameWebsiteFile, sameWebsiteFiles } from "../website-code-data";
import type { WebsiteFile } from "../website-code-data";
import { downloadWebsiteFiles, loadWebsiteFiles } from "../website-files";
import ProjectCodeEditor from "./project-code-editor";
import "./project-code.css";

type Props = {
  open: boolean;
  actions: HTMLDivElement | null;
  name: string;
  site: SiteContent;
  savedFiles?: WebsiteFile[];
  favicon?: string;
  viewport: RefObject<HTMLDivElement | null>;
  light: boolean;
  onSave: (files: WebsiteFile[] | undefined) => boolean;
  onPreview: () => void;
  onDirty: (dirty: boolean) => void;
};

function fileKind(file: WebsiteFile) {
  return "asset" in file ? "Image" : file.path.split(".").at(-1)?.toUpperCase();
}

export default function ProjectCode({ open, actions, name, site, savedFiles, favicon, viewport, light, onSave, onPreview, onDirty }: Props) {
  const [generated, setGenerated] = useState<WebsiteFile[]>();
  const [draft, setDraft] = useState<WebsiteFile[]>();
  const [path, setPath] = useState("index.html");
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [changedOnly, setChangedOnly] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newPath, setNewPath] = useState("");
  const [feedback, setFeedback] = useState("");
  const [copyConfirmation, setCopyConfirmation] = useState<{ path: string | null; message: string }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const copying = useRef(false);
  const editor = useRef<EditorView>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const configuration = JSON.stringify(site);
  const baseline = savedFiles ?? generated;
  const files = draft ?? baseline ?? [];
  const dirty = Boolean(draft && baseline && !sameWebsiteFiles(draft, baseline));
  const originals = new Map(generated?.map((file) => [file.path, file]));
  const changed = new Set((generated ? files : []).filter((file) => !sameWebsiteFile(file, originals.get(file.path))).map((file) => file.path));
  const needle = query.trim().toLowerCase();
  const visible = files.filter((file) => (!changedOnly || changed.has(file.path))
    && (file.path.toLowerCase().includes(needle) || ("text" in file && file.text.toLowerCase().includes(needle))));
  const active = files.find((file) => file.path === path) ?? files[0];
  const copiedAll = copyConfirmation?.path === null;
  const copiedFile = active && copyConfirmation?.path === active.path;
  const isText = active && "text" in active;
  const canEdit = isText && active.path !== "website.json";
  const hasFiles = files.length > 0;
  const lines = isText ? active.text.split("\n").length : 0;
  const bytes = isText ? new TextEncoder().encode(active.text).byteLength : 0;

  useEffect(() => {
    const controller = new AbortController();
    const preview = viewport.current?.querySelector("article") ?? null;
    loadWebsiteFiles(JSON.parse(configuration) as SiteContent, preview, controller.signal).then((result) => {
      if (!controller.signal.aborted) { setGenerated(result); setError(""); }
    }, (reason) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Website files couldn’t load.");
    });
    return () => controller.abort();
  }, [attempt, configuration, viewport]);

  useEffect(() => {
    onDirty(dirty);
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, onDirty]);

  useEffect(() => {
    if (open) heading.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!copyConfirmation) return;
    const timeout = window.setTimeout(() => setCopyConfirmation(undefined), 3500);
    return () => window.clearTimeout(timeout);
  }, [copyConfirmation]);

  function changeCode(text: string) {
    if (!active) return;
    setDraft((current) => (current ?? files).map((file) => file.path === active.path ? { path: file.path, text } : file));
  }

  function save() {
    if (!dirty) return;
    const validated = parseWebsiteFiles(files);
    if (!validated) {
      setFeedback("Use up to 32 website files and 384 KB of code to save this project.");
      return;
    }
    const saved = onSave(generated && sameWebsiteFiles(validated, generated) ? undefined : validated);
    setDraft(undefined);
    setFeedback(saved ? "Changes saved." : "Saved for this visit. Browser storage is unavailable.");
  }

  function toggleEditing() {
    setEditing(!editing);
    if (!editing) requestAnimationFrame(() => editor.current?.focus());
  }

  function addFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextPath = newPath.trim();
    if (!isWebsiteTextPath(nextPath)) {
      setFeedback("Enter a relative .html, .css, .js, or .json file path.");
      return;
    }
    if (files.some((file) => file.path.toLowerCase() === nextPath.toLowerCase())) {
      setFeedback("That file already exists.");
      return;
    }
    if (files.length >= 32) {
      setFeedback("This project already has 32 website files.");
      return;
    }
    setDraft([...files, { path: nextPath, text: "" }]);
    setPath(nextPath);
    setNewPath("");
    setAdding(false);
    setQuery("");
    setEditing(true);
    setFeedback("");
    requestAnimationFrame(() => editor.current?.focus());
  }

  function revertFile() {
    if (!active) return;
    const original = originals.get(active.path);
    setDraft(original
      ? files.map((file) => file.path === active.path ? original : file)
      : files.filter((file) => file.path !== active.path));
    setFeedback(original ? "File restored in draft." : "File removed from draft.");
  }

  function replaceInFiles(search: SearchQuery, view: EditorView) {
    if (view.state.readOnly || !search.valid || !active) return;
    const updatedFiles: WebsiteFile[] = [];
    const activePath = active.path;
    let activeChanges: ChangeSet | undefined;
    let fileCount = 0;
    let matchCount = 0;
    let length = files.reduce((size, file) => size + ("text" in file ? file.text.length : 0), 0);

    for (const file of files) {
      if (!("text" in file) || file.path === "website.json") {
        updatedFiles.push(file);
        continue;
      }
      const doc = file.path === activePath ? view.state.doc : Text.of(file.text.split("\n"));
      const cursor = search.getCursor(doc);
      const edits: ChangeSpec[] = [];
      for (let match = cursor.next(); !match.done; match = cursor.next()) {
        const { from, to } = match.value;
        if ("precise" in match.value && !match.value.precise) continue;
        length += search.replace.length - (to - from);
        edits.push({ from, to, insert: search.replace });
      }
      if (!edits.length) {
        updatedFiles.push(file);
        continue;
      }
      if (length > maxWebsiteCodeBytes) {
        return "The replacements would exceed the project’s 384 KB code limit.";
      }
      const changes = ChangeSet.of(edits, doc.length);
      if (file.path === activePath) activeChanges = changes;
      updatedFiles.push({ path: file.path, text: changes.apply(doc).toString() });
      fileCount++;
      matchCount += edits.length;
    }
    if (!matchCount) {
      return "No matches in editable files.";
    }
    if (activeChanges) view.dispatch({ changes: activeChanges, userEvent: "input.replace.all" });
    setDraft(updatedFiles);
    return `Replaced ${matchCount} ${matchCount === 1 ? "match" : "matches"} in ${fileCount} ${fileCount === 1 ? "file" : "files"}.`;
  }

  async function copy(text: string, filePath: string | null) {
    if (copying.current) return;
    copying.current = true;
    setCopyConfirmation(undefined);
    setFeedback("");
    try {
      await navigator.clipboard.writeText(text);
      setCopyConfirmation({ path: filePath, message: filePath === null ? "Website code copied." : `${filePath} copied.` });
    } catch {
      setFeedback(filePath === null
        ? "Clipboard unavailable. Download the ZIP to get all the files."
        : "Clipboard unavailable. Select the code and use your copy shortcut.");
    } finally {
      copying.current = false;
    }
  }

  async function download() {
    setDownloading(true);
    try {
      await downloadWebsiteFiles(name, files, favicon);
      setFeedback("Website ZIP ready.");
    } catch (reason) {
      setFeedback(reason instanceof Error ? reason.message : "The ZIP couldn’t be created.");
    } finally {
      setDownloading(false);
    }
  }

  return <section id="project-code-workspace" className="project-code-workspace" data-open={open} inert={!open} aria-label="Code workspace"
    onKeyDown={(event) => {
      if (event.key === "Escape" && !event.defaultPrevented && !adding && event.target instanceof Element && !event.target.closest("input, .cm-editor")) onPreview();
    }}>
    <h2 ref={heading} className="sr-only" tabIndex={-1}>Code workspace</h2>
    {open && actions && createPortal(<>
        <button type="button" className="secondary" onClick={onPreview} data-tooltip="Return to website preview" data-tooltip-placement="bottom"><Monitor size={16} aria-hidden="true" />Preview</button>
        <button type="button" className="secondary" disabled={!canEdit && !editing} aria-pressed={editing} onClick={toggleEditing} data-tooltip="Edit the selected file" data-tooltip-placement="bottom">
          <Pencil size={15} aria-hidden="true" />{editing ? "Editing code" : "Edit code"}
        </button>
        {dirty && <button type="button" className="secondary project-code-save" onClick={save} data-tooltip-placement="bottom"><Check size={16} aria-hidden="true" />Save changes</button>}
        <button type="button" className="secondary project-code-copy-all" disabled={!hasFiles} data-copied={copiedAll} data-tooltip={copiedAll ? "Website code copied" : "Copy all code files"} data-tooltip-placement="bottom"
          onClick={() => void copy(files.flatMap((file) => "text" in file ? [`--- ${file.path} ---\n${file.text}`] : []).join("\n\n"), null)}>
          {copiedAll ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}{copiedAll ? "Copied" : "Copy all"}
        </button>
        <button type="button" className="secondary project-code-download" disabled={!hasFiles || downloading} onClick={() => void download()} data-tooltip="Download website ZIP" data-tooltip-placement="bottom">
          <ArrowDownToLine size={16} aria-hidden="true" />{downloading ? "Preparing ZIP…" : "Download"}
        </button>
      </>, actions)}
    {!hasFiles ? <div className="project-code-empty">
      <p role={error ? "alert" : "status"}>{error || "Loading website files…"}</p>
      {error && <button type="button" className="secondary" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Retry</button>}
    </div> : <div className="project-code-body">
      <aside className="project-code-sidebar" aria-label="Website files">
        <div className="project-code-sidebar-heading">
          <h3><FolderOpen size={15} aria-hidden="true" /> Files</h3>
          <button type="button" className="icon-button" aria-label={adding ? "Cancel new file" : "Add website file"} aria-expanded={adding}
            onClick={() => { setAdding(!adding); setFeedback(""); }}>{adding ? <X size={16} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}</button>
        </div>
        {adding && <form className="project-code-new-file" onSubmit={addFile}>
          <input autoFocus value={newPath} onChange={(event) => setNewPath(event.target.value)} aria-label="New file path" placeholder="e.g. scripts/menu.js" required />
          <button type="submit" className="secondary">Add file</button>
        </form>}
        <label className="project-code-query">
          <Search size={15} aria-hidden="true" />
          <input type="search" aria-label="Search files and contents" placeholder="Search files & code" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <div className="project-code-filters" role="group" aria-label="Filter files">
          <button type="button" aria-pressed={!changedOnly} onClick={() => setChangedOnly(false)}>All files</button>
          <button type="button" aria-pressed={changedOnly} onClick={() => setChangedOnly(true)}>Changed <span>{changed.size}</span></button>
        </div>
        <nav className="project-code-file-list" aria-label="Files">
          {visible.map((file) => {
            const Icon = "text" in file ? FileCode : FileImage;
            return <button type="button" key={file.path} aria-current={file.path === active?.path ? "true" : undefined}
              data-kind={fileKind(file)} data-tooltip={file.path}
              onClick={() => { setPath(file.path); setFeedback(""); }}>
              <Icon size={15} aria-hidden="true" /><span>{file.path}</span>
              {changed.has(file.path) && <i aria-label="Changed" />}
            </button>;
          })}
          {!visible.length && <p>{query ? "No matching files." : "No changed files."}</p>}
        </nav>
      </aside>
      {active && <section className="project-code-file" aria-label="Selected file">
        <header className="project-code-file-heading">
          <strong title={active.path}>{active.path}</strong>
          <span className="project-code-badge">{fileKind(active)}</span>
          {changed.has(active.path) && <span className="project-code-badge" data-changed="true">Changed</span>}
          <div className="project-code-file-actions">
            {isText && <>
              <button type="button" className="icon-button" aria-label="Find in file" onClick={() => { if (editor.current) openSearchPanel(editor.current); }}><Search size={16} aria-hidden="true" /></button>
              <button type="button" className="icon-button" aria-label="Copy file" data-copied={copiedFile} data-tooltip={copiedFile ? "File copied" : "Copy file"}
                onClick={() => void copy(active.text, active.path)}>
                {copiedFile ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              </button>
            </>}
            {generated && changed.has(active.path) && <button type="button" className="icon-button" aria-label={originals.has(active.path) ? "Revert file to generated version" : "Remove added file"}
              onClick={revertFile}>{originals.has(active.path) ? <RotateCcw size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}</button>}
          </div>
        </header>
        {"text" in active
          ? <ProjectCodeEditor key={active.path} path={active.path} code={active.text} light={light} editor={editor}
            editable={open && editing && active.path !== "website.json"} onChange={changeCode} onSave={save}
            onReplaceInFiles={replaceInFiles} onEnableEditing={canEdit ? () => setEditing(true) : undefined} />
          : <div className="project-code-asset"><img src={active.asset} alt={active.path} /></div>}
        <footer className="project-code-status">
          {isText && <span>{lines} {lines === 1 ? "line" : "lines"} · {bytes.toLocaleString()} B · UTF-8</span>}
          <span role="status">{feedback || copyConfirmation?.message || (dirty ? "Unsaved changes" : editing && canEdit ? "Editing" : "Read only")}</span>
          {dirty && <button type="button" className="secondary" onClick={() => { setDraft(undefined); setFeedback("Draft discarded."); }}>Discard edits</button>}
        </footer>
      </section>}
    </div>}
  </section>;
}
