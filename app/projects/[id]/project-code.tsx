import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownToLine, Check, Copy, Ellipsis, Monitor, Pencil, RotateCcw, Search, Trash2, Undo2 } from "lucide-react";
import { openSearchPanel } from "@codemirror/search";
import type { SearchQuery } from "@codemirror/search";
import { ChangeSet, Text } from "@codemirror/state";
import type { ChangeSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { maxWebsiteCodeBytes, parseWebsiteFiles, sameWebsiteFile, sameWebsiteFiles, validWebsiteFolders, type WebsiteFile } from "../website-code-data";
import { downloadWebsiteFiles } from "../website-files";
import FileBrowser, { fileKind } from "./file-browser";
import { FileTools, type FileAction } from "./file-tools";
import { parseFileSet, sizeIssue, validateDestination, type FileSet } from "./file-operations";
import ProjectCodeEditor from "./project-code-editor";
import "./project-code.css";

type Props = {
  open: boolean;
  actions: HTMLDivElement | null;
  name: string;
  storageKey: string | null;
  savedFiles?: WebsiteFile[];
  savedFolders?: string[];
  favicon?: string;
  light: boolean;
  failed: boolean;
  onRetry: () => void;
  onSave: (files: WebsiteFile[], folders: string[]) => string | undefined;
  onPreview: () => void;
  onDirty: (dirty: boolean) => void;
};

type Draft = { base: FileSet; data: FileSet };

function sameSet(a: FileSet, b: FileSet) {
  return sameWebsiteFiles(a.files, b.files) && JSON.stringify(a.folders) === JSON.stringify(b.folders);
}

function readDraft(key: string | null): Draft | undefined {
  if (!key) return;
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? "null");
    const base = parseFileSet(value?.base);
    const data = parseFileSet(value?.data);
    if (base && data && !sameSet(base, data)) return {base, data};
  } catch { /* The saved project is still available without tab storage. */ }
}

export default function ProjectCode(props: Props) {
  if (!props.savedFiles?.length) return <section id="project-code-workspace" className="project-code-workspace" data-open={props.open} inert={!props.open}>
    <div className="project-code-empty">
      <p role={props.failed ? "alert" : "status"}>{props.failed ? "Website files couldn’t load." : "Loading website files…"}</p>
      {props.failed && <button type="button" className="secondary" onClick={props.onRetry}>Retry</button>}
      <button type="button" className="secondary" onClick={props.onPreview}>Preview</button>
    </div>
  </section>;
  return <CodeWorkspace {...props} baseline={{files:props.savedFiles, folders:validWebsiteFolders(props.savedFolders) ? props.savedFolders : []}}/>;
}

function CodeWorkspace({open, actions, name, baseline, storageKey, favicon, light, onSave, onPreview, onDirty}: Props & {baseline: FileSet}) {
  const [draft, setDraft] = useState(() => readDraft(storageKey));
  const [undo, setUndo] = useState<{draft: Draft; path: string}>();
  const [path, setPath] = useState("index.html");
  const [expanded, setExpanded] = useState(false);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [action, setAction] = useState<FileAction>();
  const [recoveryError, setRecoveryError] = useState(false);
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const [feedback, setFeedback] = useState(draft ? "Recovered your draft." : "");
  const [copyConfirmation, setCopyConfirmation] = useState<{ path: string | null; message: string }>();
  const [downloading, setDownloading] = useState(false);
  const copying = useRef(false);
  const editor = useRef<EditorView>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const current = draft?.data ?? baseline;
  const {files, folders} = current;
  const base = draft?.base ?? baseline;
  const stale = Boolean(draft && !sameSet(base, baseline));
  const originals = new Map(base.files.map(file => [file.path, file]));
  const changed = new Set(files.filter(file => !sameWebsiteFile(file, originals.get(file.path))).map(file => file.path));
  const removed = base.files.filter(file => !files.some(f => f.path === file.path));
  const foldersChanged = folders.filter(folder => !base.folders.includes(folder));
  const removedFolders = base.folders.filter(folder => !folders.includes(folder));
  const dirty = stale || !!(changed.size || removed.length || foldersChanged.length || removedFolders.length);
  const active = files.find(file => file.path === path) ?? files[0];
  const copiedAll = copyConfirmation?.path === null;
  const copiedFile = active && copyConfirmation?.path === active.path;
  const isText = active && "text" in active;
  const canEdit = isText && active.path !== "website.json";
  const hasFiles = files.length > 0;
  const lines = isText ? active.text.split("\n").length : 0;
  const bytes = isText ? new TextEncoder().encode(active.text).byteLength : 0;

  // A resolved draft must not mask a later build or version restore.
  useEffect(() => {
    if (draft && !dirty) setDraft(undefined);
  }, [dirty, draft]);

  // A dialog is bound to the file set it opened on, even during slow imports.
  useLayoutEffect(() => {
    setAction(undefined);
  }, [open, files]);

  // The draft belongs to this tab and account. Only Save advances the baseline.
  useEffect(() => {
    if (!storageKey) { setRecoveryError(dirty); return; }
    if (!dirty || !draft) {
      try { sessionStorage.removeItem(storageKey); } catch { /* Storage disabled. */ }
      setRecoveryError(false);
      return;
    }
    const persist = () => {
      try {
        if (!parseWebsiteFiles(draft.data.files)) { setRecoveryError(true); return; }
        sessionStorage.setItem(storageKey, JSON.stringify(draft));
        setRecoveryError(false);
      } catch { setRecoveryError(true); }
    };
    const timer = setTimeout(persist, 250);
    window.addEventListener("pagehide", persist);
    return () => { clearTimeout(timer); window.removeEventListener("pagehide", persist); };
  }, [dirty, draft, storageKey]);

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
    setUndo(undefined);
    setFeedback("");
    setDraft({base, data:{folders,files:files.map(file => file.path === active.path ? {path:file.path,text} : file)}});
  }

  function apply(data: FileSet, message: string, selected?: string, edit?: boolean) {
    setUndo({draft:{base,data:current},path:active.path});
    setDraft({base,data});
    setFeedback(message);
    setAction(undefined);
    if (selected) {
      setQuery("");
      setCollapsed(collapsed.filter(folder => !selected.startsWith(folder + "/")));
      setExpanded(selected.endsWith("/"));
      if (!selected.endsWith("/")) setPath(selected);
    } else if (!data.files.some(file => file.path === active.path)) setPath("index.html");
    if (edit) {
      setEditing(true);
      requestAnimationFrame(() => editor.current?.focus());
    }
  }

  function restore(file: WebsiteFile) {
    if (files.some(f => f.path.toLowerCase() === file.path.toLowerCase())) return setFeedback("Rename the conflicting file before restoring.");
    const next = [...files];
    const following = new Set(base.files.slice(base.files.indexOf(file) + 1).map(item => item.path));
    const position = next.findIndex(item => following.has(item.path));
    next.splice(position < 0 ? next.length : position, 0, file);
    const issue = sizeIssue(next);
    if (issue) return setFeedback(issue);
    apply({files:next,folders}, "File restored.", file.path);
  }

  function save() {
    if (!dirty || stale) return;
    const validated = parseWebsiteFiles(files);
    if (!validated) return setFeedback(sizeIssue(files) ?? "Check the file names before saving.");
    const error = onSave(validated, folders);
    if (error) return setFeedback(error);
    setDraft(undefined);
    setUndo(undefined);
    setFeedback("Changes saved.");
  }

  function toggleEditing() {
    setEditing(!editing);
    if (!editing) requestAnimationFrame(() => editor.current?.focus());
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
    apply({files:updatedFiles, folders}, "Replaced matches.");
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
      await downloadWebsiteFiles(name, files, favicon, folders);
      setFeedback("Website ZIP ready.");
    } catch (reason) {
      setFeedback(reason instanceof Error ? reason.message : "The ZIP couldn’t be created.");
    } finally {
      setDownloading(false);
    }
  }

  return <section id="project-code-workspace" className="project-code-workspace" data-open={open} inert={!open} aria-label="Code workspace"
    onKeyDown={(event) => {
      if (event.key !== "Escape" || event.defaultPrevented || action || !(event.target instanceof Element)) return;
      const toggle = event.currentTarget.querySelector<HTMLButtonElement>(".file-browser-toggle");
      if (expanded && toggle?.offsetWidth) {
        event.preventDefault();
        setExpanded(false);
        toggle.focus({preventScroll:true});
      } else if (!event.target.closest("input, .cm-editor")) onPreview();
    }}>
    <h2 ref={heading} className="sr-only" tabIndex={-1}>Code workspace</h2>
    {open && actions && createPortal(<>
        <button type="button" className="secondary" onClick={onPreview}><Monitor size={16} aria-hidden="true" />Preview</button>
        <button type="button" className="secondary" disabled={!canEdit && !editing} aria-pressed={editing} onClick={toggleEditing}>
          <Pencil size={15} aria-hidden="true" />{editing ? "Editing code" : "Edit code"}
        </button>
        <button type="button" className="secondary project-code-save" aria-label="Save changes" disabled={!dirty || stale} onClick={save}><Check size={16} aria-hidden="true" /><span>Save<span> changes</span></span></button>
        <button type="button" className="secondary project-code-copy-all" disabled={!hasFiles} data-copied={copiedAll} data-tooltip={copiedAll ? "Website code copied" : "Copy all code files"} data-tooltip-placement="bottom"
          onClick={() => void copy(files.flatMap((file) => "text" in file ? [`--- ${file.path} ---\n${file.text}`] : []).join("\n\n"), null)}>
          {copiedAll ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}<span>{copiedAll ? "Copied" : "Copy all"}</span>
        </button>
        <button type="button" className="secondary project-code-download" disabled={!hasFiles || downloading} onClick={() => void download()} data-tooltip="Download website ZIP" data-tooltip-placement="bottom">
          <ArrowDownToLine size={16} aria-hidden="true" /><span>{downloading ? "Preparing ZIP…" : "Download"}</span>
        </button>
      </>, actions)}
    <div className="project-code-body">
      <FileBrowser current={current} active={active.path} changed={changed} removed={removed} foldersChanged={foldersChanged}
        removedFolders={removedFolders} onAction={setAction} onSelect={path => {setPath(path);setFeedback("");}}
        onRestore={restore} onRestoreFolder={folder => {
          const issue = validateDestination(current, folder, "folder");
          if (issue) return setFeedback(issue);
          apply({files,folders:[...folders,folder]}, "Folder restored.", folder + "/");
        }}
        expanded={expanded} setExpanded={setExpanded} collapsed={collapsed} setCollapsed={setCollapsed} query={query} setQuery={setQuery}/>
      {active && <section className="project-code-file" aria-label="Selected file" onFocus={() => expanded && setExpanded(false)}>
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
            {changed.has(active.path) && <button type="button" className="icon-button" aria-label={originals.has(active.path) ? "Revert file to saved version" : "Remove added file"}
              onClick={() => setAction({kind:"revert",file:active})}>{originals.has(active.path) ? <RotateCcw size={16}/> : <Trash2 size={16}/>}</button>}
            <button type="button" className="icon-button" aria-label="Selected file actions" aria-haspopup="dialog"
              onClick={() => setAction({kind:"file",file:active})}><Ellipsis size={17}/></button>
          </div>
        </header>
        {"text" in active
          ? <ProjectCodeEditor key={active.path} path={active.path} code={active.text} light={light} editor={editor}
            editable={open && editing && active.path !== "website.json"} onChange={changeCode} onSave={save}
            onReplaceInFiles={replaceInFiles} onEnableEditing={canEdit ? () => setEditing(true) : undefined} />
          : <div className="project-code-asset"><img src={active.asset} alt={active.path} /></div>}
        <footer className="project-code-status">
          <span className="file-status-message" role="status">{stale ? "Saved version changed. Download your draft or discard edits."
            : recoveryError ? "Draft recovery unavailable. Save or download before leaving."
            : feedback || copyConfirmation?.message || (dirty ? "Draft · Save to preview" : editing && canEdit ? "Editing" : "Read only")}</span>
          {isText && <span className="file-info">{lines} {lines === 1 ? "line" : "lines"} · {bytes.toLocaleString()} B · UTF-8</span>}
          {undo && sameSet(undo.draft.base,baseline) && <button type="button" className="secondary"
            onClick={() => {setDraft(undo.draft);setPath(undo.path);setUndo(undefined);setFeedback("Action undone.");}}><Undo2 size={13}/>Undo</button>}
          {dirty && <button type="button" className="secondary" onClick={() => setAction({kind:"discard"})}>Discard edits</button>}
        </footer>
      </section>}
    </div>
    {open && action && <FileTools action={action} current={current}
      original={"file" in action && changed.has(action.file.path) ? originals.get(action.file.path) : undefined}
      onClose={() => setAction(undefined)} onApply={apply}
      onDiscard={() => {
        setAction(undefined);
        setUndo(undefined);
        setDraft(undefined);
        setFeedback("Draft discarded.");
      }}/>}
  </section>;
}
