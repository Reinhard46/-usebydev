import { useRef, useState } from "react";
import { ChevronDown, ChevronRight, Ellipsis, FileCode, FileImage, Folder, FolderOpen, Plus, RotateCcw, Search } from "lucide-react";
import type { WebsiteFile } from "../website-code-data";
import { basename, directory, foldersOf, type FileSet } from "./file-operations";
import type { FileAction } from "./file-tools";

export function fileKind(file: WebsiteFile) {
  return "asset" in file ? "Image" : file.path.split(".").at(-1)?.toUpperCase();
}

export default function FileBrowser({current, active, changed, removed, foldersChanged, removedFolders, onAction, onSelect, onRestore, onRestoreFolder, expanded, setExpanded, collapsed, setCollapsed, query, setQuery}: {
  current: FileSet;
  active: string;
  changed: Set<string>;
  removed: WebsiteFile[];
  foldersChanged: string[];
  removedFolders: string[];
  onAction: (action: FileAction) => void;
  onSelect: (path: string) => void;
  onRestore: (file: WebsiteFile) => void;
  onRestoreFolder: (folder: string) => void;
  expanded: boolean;
  setExpanded: (value: boolean) => void;
  collapsed: string[];
  setCollapsed: (value: string[]) => void;
  query: string;
  setQuery: (value: string) => void;
}) {
  const toggle = useRef<HTMLButtonElement>(null);
  const [changedOnly, setChangedOnly] = useState(false);
  const needle = query.trim().toLowerCase();
  const matches = (file: WebsiteFile) => file.path.toLowerCase().includes(needle) || ("text" in file && file.text.toLowerCase().includes(needle));
  const visible = current.files.filter(f => (!changedOnly || changed.has(f.path)) && matches(f));
  const deleted = changedOnly ? removed.filter(matches) : [];
  const deletedFolders = changedOnly ? removedFolders.filter(folder => folder.toLowerCase().includes(needle)) : [];
  const folders = foldersOf({files:visible, folders:(changedOnly ? foldersChanged : current.folders).filter(folder => folder.toLowerCase().includes(needle))});

  function list(folder: string, depth: number) {
    return <>
      {folders.filter(f => directory(f) === folder).map(path => {
        const open = !collapsed.includes(path);
        const Arrow = open ? ChevronDown : ChevronRight;
        const Icon = open ? FolderOpen : Folder;
        return <div key={path}>
          <div className="file-row" style={{paddingInlineStart:depth * 18}}>
            <button type="button" title={path} aria-expanded={open}
              onClick={() => setCollapsed(open ? [...collapsed,path] : collapsed.filter(item => item !== path))}>
              <Arrow size={13}/><Icon size={15}/><span>{basename(path)}</span>
              {foldersChanged.includes(path) && <i aria-label="New folder"/>}
            </button>
            <button type="button" aria-label={"Folder actions for " + path} aria-haspopup="dialog" onClick={() => onAction({kind:"folder",path})}><Ellipsis size={16}/></button>
          </div>
          {open && list(path, depth + 1)}
        </div>;
      })}
      {visible.filter(file => directory(file.path) === folder).map(file => {
        const Icon = "text" in file ? FileCode : FileImage;
        return <div className="file-row" key={file.path} style={{paddingInlineStart:depth * 18}}>
          <button type="button" aria-current={file.path === active ? "true" : undefined} data-kind={fileKind(file)} title={file.path}
            onClick={() => {
              onSelect(file.path);
              setExpanded(false);
              if (toggle.current?.offsetWidth) toggle.current.focus({preventScroll:true});
            }}>
            <Icon size={15}/><span>{basename(file.path)}</span>
            {changed.has(file.path) && <i aria-label="Changed"/>}
          </button>
          <button type="button" aria-label={"File actions for " + file.path} aria-haspopup="dialog" onClick={() => onAction({kind:"file",file})}><Ellipsis size={16}/></button>
        </div>;
      })}
    </>;
  }
  return <aside className="project-code-sidebar" aria-label="Website files" data-expanded={expanded}>
    <div className="project-code-sidebar-heading">
      <h3><FolderOpen size={15} aria-hidden="true"/> Files</h3>
      <button type="button" ref={toggle} className="file-browser-toggle" aria-expanded={expanded} aria-controls="project-file-tree"
        onClick={() => setExpanded(!expanded)}><FolderOpen size={16}/>Files{expanded ? <ChevronDown size={16}/> : <ChevronRight size={16}/>}</button>
      <button type="button" className="icon-button" aria-label="Add website file" title="Add files or folders" aria-haspopup="dialog"
        onClick={() => onAction({kind:"add",path:""})}><Plus size={17}/></button>
    </div>
    <div id="project-file-tree">
      <label className="project-code-query">
        <Search size={15} aria-hidden="true"/>
        <input type="search" aria-label="Search files and contents" placeholder="Search files & code" value={query}
          onChange={event => {setQuery(event.target.value); setCollapsed([]);}}/>
      </label>
      <div className="project-code-filters" role="group" aria-label="Filter files">
        <button type="button" aria-pressed={!changedOnly} onClick={() => setChangedOnly(false)}>All files</button>
        <button type="button" aria-pressed={changedOnly} onClick={() => {setChangedOnly(true);setCollapsed([]);}}>Changed <span>{changed.size + removed.length + foldersChanged.length + removedFolders.length}</span></button>
      </div>
      <nav className="project-code-file-list" aria-label="Files">
        {list("",0)}
        {(deleted.length > 0 || deletedFolders.length > 0) && <p>Removed from draft</p>}
        {deleted.map(file => <button key={file.path} type="button" title={file.path} aria-label={"Restore " + file.path} onClick={() => onRestore(file)}>
          <RotateCcw size={14}/><span>{file.path}</span></button>)}
        {deletedFolders.map(path => <button key={path} type="button" title={path} aria-label={"Restore folder " + path} onClick={() => onRestoreFolder(path)}>
          <RotateCcw size={14}/><span>{path}/</span></button>)}
        {!visible.length && !folders.length && !deleted.length && !deletedFolders.length && <p>{needle ? "No matching files." : "No unsaved changes."}</p>}
      </nav>
    </div>
  </aside>;
}
