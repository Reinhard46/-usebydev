import { useLayoutEffect, useRef, useState } from "react";
import { Copy, Download, FilePlus2, FolderInput, FolderPlus, ImagePlus, Link2, Pencil, RotateCcw, Trash2, Upload, X } from "lucide-react";
import AppSelect from "../../ui/app-select";
import type { WebsiteFile } from "../website-code-data";
import { useProjectPopover } from "./project-popover";
import { addToPage, basename, directory, foldersOf, importFiles, inFolder, locked, relocate, sizeIssue, validateDestination, type FileSet } from "./file-operations";

export type FileAction =
  | {kind: "add" | "folder"; path: string}
  | {kind: "file" | "revert"; file: WebsiteFile}
  | {kind: "discard"};

type Step = FileAction["kind"] | "new" | "new-folder" | "rename" | "move" | "duplicate" | "delete" | "delete-folder" | "upload" | "images" | "attach";
const titles: Record<Step, string> = {
  add: "Add to project", folder: "Folder actions", file: "File actions", new: "New file", "new-folder": "New folder",
  upload: "Upload files", images: "Upload images and logos", move: "Move file", rename: "Rename file", duplicate: "Duplicate file",
  delete: "Delete file", "delete-folder": "Delete empty folder", revert: "Revert file", discard: "Discard edits", attach: "Add to page",
};

function downloadOne(file: WebsiteFile) {
  const link = document.createElement("a");
  link.download = basename(file.path);
  link.href = "asset" in file ? file.asset : URL.createObjectURL(new Blob([file.text], {type: "text/plain;charset=utf-8"}));
  link.click();
  if ("text" in file) setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function FileTools({action, current, original, onClose, onApply, onDiscard}: {
  action: FileAction;
  current: FileSet;
  original?: WebsiteFile;
  onClose: () => void;
  onApply: (next: FileSet, message: string, path?: string, edit?: boolean) => void;
  onDiscard: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const file = "file" in action ? action.file : undefined;
  const path = file?.path ?? ("path" in action ? action.path : "");
  const [step, setStep] = useState<Step>(action.kind);
  const [folder, setFolder] = useState(file ? directory(path) : path);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const folders = foldersOf(current);
  const {files} = current;
  const menu = step === "add" || step === "folder" || step === "file";
  const importing = step === "images" || step === "upload";
  const creating = step === "new" || step === "new-folder";
  const destructive = ["delete","delete-folder","discard","revert"].includes(step);
  const nameInput = creating || step === "rename" || step === "duplicate";
  const chooseFolder = importing || creating || step === "move" || step === "duplicate";
  const extension = path.slice(path.lastIndexOf("."));
  useProjectPopover(ref);
  useLayoutEffect(() => {
    const field = ref.current?.querySelector<HTMLInputElement>("input[type=text]");
    if (field) { field.focus(); field.select(); }
    else ref.current?.querySelector<HTMLButtonElement>(menu ? ".file-tool-options button" : ".file-cancel")?.focus();
  }, [menu, step]);

  function choose(next: Step) {
    setError("");
    setValue(next === "duplicate" ? basename(path).slice(0,-extension.length) + "-copy" + extension
      : next === "rename" ? basename(path) : "");
    setStep(next);
  }

  function commit(next: FileSet, message: string, selected?: string, edit?: boolean) {
    const issue = sizeIssue(next.files);
    if (issue) return setError(issue);
    onApply(next, message, selected, edit);
  }

  async function readUploads(selection: File[]) {
    const dialog = ref.current;
    if (!selection.length || busy || !dialog) return;
    setBusy(true);
    setError("");
    try {
      const updated = await importFiles(current, folder, selection, step === "images");
      if (dialog.open) commit({...current, files:updated}, "Added " + selection.length + (selection.length === 1 ? " file." : " files."), updated[files.length].path);
    } catch (reason) {
      if (dialog.open) setError(reason instanceof Error && !(reason instanceof DOMException) ? reason.message : "Could not read these files. Try again.");
    } finally {
      if (dialog.open) setBusy(false);
    }
  }

  function submit() {
    if (step === "discard") return onDiscard();
    if (step === "delete-folder") return onApply({...current, folders:current.folders.filter(f => f !== path)}, "Folder removed.");
    if (importing) return upload.current?.click();
    if (step === "delete" || step === "revert") {
      const replacement = step === "revert" && original;
      const updated = replacement ? files.map(f => f.path === path ? replacement : f) : files.filter(f => f.path !== path);
      return commit({...current, files:updated}, replacement ? "Saved file restored." : "File removed.");
    }
    if (step === "attach") {
      try { commit({...current, files:addToPage(files,path)}, "Added to index.html.", "index.html"); }
      catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update the page."); }
      return;
    }
    const name = step === "move" ? basename(path) : value.trim();
    if (!creating && (name.includes("/") || !name.endsWith(extension))) return setError("Keep the " + extension + " extension and use Move to change folders.");
    const next = inFolder(folder, name);
    if (next === path && file) return setError("Choose a different name or folder.");
    const issue = validateDestination(current, next, step === "new-folder" ? "folder" : file && "asset" in file ? "image" : "text",
      step === "move" || step === "rename" ? path : undefined);
    if (issue) return setError(issue);
    if (step === "new-folder") {
      return onApply({...current, folders:[...current.folders, next]}, "Folder created.", next + "/");
    }
    const updated = creating ? [...files, {path:next, text:""}] : relocate(files,path,next,step === "duplicate");
    commit({...current, files:updated}, creating ? "File created." : step === "duplicate" ? "File duplicated." : "Path updated. Check dynamic links.",next,creating);
  }

  return <dialog ref={ref} className="project-tool-panel file-tools" aria-label={titles[step]}
    onCancel={event => {event.preventDefault();onClose();}}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div>
      <header><h3>{titles[step]}</h3><button className="icon-button" type="button" aria-label="Close file actions" onClick={onClose}><X size={17}/></button></header>
      {path && <p className="file-tool-path">{path}</p>}
      {menu ? <div className="file-tool-options">
        {!file ? <>
          <button type="button" onClick={() => choose("new")}><FilePlus2/>New file</button>
          <button type="button" onClick={() => choose("new-folder")}><FolderPlus/>New folder</button>
          <button type="button" onClick={() => choose("upload")}><Upload/>Upload files</button>
          <button type="button" onClick={() => choose("images")}><ImagePlus/>Upload images and logos</button>
          {step === "folder" && ![...files.map(f => f.path),...folders].some(item => item.startsWith(path + "/")) &&
            <button type="button" data-danger onClick={() => choose("delete-folder")}><Trash2/>Delete empty folder</button>}
        </> : <>
          {/\.(css|js|jpe?g|png|webp)$/i.test(path) && <button type="button" onClick={() => choose("attach")}><Link2/>Add to page</button>}
          {!locked(path) && <>
            <button type="button" onClick={() => choose("rename")}><Pencil/>Rename</button>
            <button type="button" onClick={() => choose("move")}><FolderInput/>Move</button>
          </>}
          <button type="button" onClick={() => choose("duplicate")}><Copy/>Duplicate</button>
          <button type="button" onClick={() => {downloadOne(file);onClose();}}><Download/>Download file</button>
          {original && <button type="button" onClick={() => choose("revert")}><RotateCcw/>Revert to saved</button>}
          {!locked(path) && <button type="button" data-danger onClick={() => choose("delete")}><Trash2/>Delete file</button>}
        </>}
      </div> : <form onSubmit={event => {event.preventDefault();submit();}}>
        {chooseFolder && <AppSelect label="Destination folder" value={folder} onChange={setFolder} disabled={busy}
          options={["",...folders].map(value => ({value,label:value || "Project root"}))}/>}
        {nameInput && <label>{step === "new-folder" ? "Folder name" : "File name"}
          <input type="text" required maxLength={160} autoComplete="off" spellCheck={false}
            aria-label={step === "new-folder" ? "New folder name" : step === "new" ? "New file path" : "File name"}
            value={value} onChange={event => {setValue(event.target.value);setError("");}}
            placeholder={step === "new-folder" ? "e.g. images" : "e.g. menu.js"}/></label>}
        {importing && <>
          <input hidden type="file" ref={upload} multiple accept={(step === "images" ? "" : ".html,.css,.js,.json,") + ".png,.jpg,.jpeg,.webp"}
            onChange={event => {void readUploads(Array.from(event.target.files ?? []));event.target.value = "";}}/>
          <p>{step === "upload" && "HTML, CSS, JS and JSON up to 384 KB of code. "}PNG, JPG or WebP up to 512 KB of images in total. Spaces in file names become hyphens.</p>
        </>}
        {step === "new" && <p>Use .html, .css, .js or .json. You can include a folder in the path.</p>}
        {step === "attach" && <p>{/\.css$/i.test(path) ? "Link this stylesheet in index.html?" : /\.js$/i.test(path)
          ? "Load this script on your home page? Only add code you trust." : "Place this image at the end of your home page?"}</p>}
        {(step === "move" || step === "rename") && <p>Local HTML links and CSS image paths will update. Check any paths created by scripts.</p>}
        {step === "revert" && <p>{original ? "Replace this draft with the last saved file?" : "Remove this new file from the draft?"}</p>}
        {step === "delete" && <p>Remove this file from your draft? Links to it may stop working. You can undo before saving.</p>}
        {step === "delete-folder" && <p>Remove this empty folder from your draft?</p>}
        {step === "discard" && <p>Discard all unsaved changes and return to the last saved version?</p>}
        <p className="file-tool-error" role="alert">{error}</p>
        <footer><button type="button" className="secondary file-cancel" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={busy} className="secondary file-confirm" data-danger={destructive || undefined}>
            {busy ? "Reading…" : importing ? "Choose files" : step === "new" ? "Add file" : step === "new-folder" ? "Create folder" : titles[step]}
          </button></footer>
      </form>}
    </div>
  </dialog>;
}
