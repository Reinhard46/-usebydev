'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Copy, FileUp, FolderOpen, Search, X } from 'lucide-react';
import './projects.css';
import { readProjectFile, type Project } from './project-directory';

import { projectKeyFor } from "../../build/project-storage";
import { projectsPath } from "../destinations";
import { mergeProjects } from "./project-directory";

const pageSize = 10;
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const time = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

function Preview({ project }: { project: Project }) {
  return <span className="pj-preview" aria-hidden="true">
    {project.preview ? <img src={project.preview} alt="" onError={e => { e.currentTarget.hidden = true; }}/> : null}
    <FolderOpen size={19}/>
  </span>;
}

function Status({ state }: { state: Project['status'] }) {
  return <span className={'pj-status pj-' + state.toLowerCase()}>{state}</span>;
}

function Details({ project, close }: { project: Project; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copy, setCopy] = useState('');
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function copyId() {
    try {
      await navigator.clipboard.writeText(project.id);
      setCopy('Copied');
    } catch {
      setCopy('Select the ID to copy it.');
    }
  }
  return <dialog ref={dialog} aria-labelledby="pj-detail-title" className="pj-detail" onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === e.currentTarget && e.clientX < e.currentTarget.getBoundingClientRect().left) close(); }}>
    <div className="pj-detail-head"><strong>Project details</strong><button aria-label="Close project details" onClick={close}><X size={18}/></button></div>
    <div className="pj-detail-body">
      <Preview project={project}/>
      <h2 id="pj-detail-title">{project.name}</h2>
      <dl>
        <div><dt>Owner</dt><dd>{project.owner || 'Not recorded'}</dd></div>
        <div><dt>Deployment</dt><dd><Status state={project.status}/></dd></div>
        <div><dt>Last updated</dt><dd>{project.updated ? time.format(project.updated) : 'Not recorded'}</dd></div>
        {!!project.created && <div><dt>Created</dt><dd>{time.format(project.created)}</dd></div>}
        <div><dt>Source</dt><dd>{project.source}</dd></div>
        {project.platform && <div><dt>Platform</dt><dd>{project.platform}</dd></div>}
        {project.id && <div><dt>Project ID</dt><dd className="pj-id"><code>{project.id}</code><button onClick={copyId} aria-label="Copy project ID">{copy === 'Copied' ? <Check size={15}/> : <Copy size={15}/>}</button></dd></div>}
      </dl>
      <div role="status" className="pj-copy">{copy}</div>
      {project.history.length > 0 && <><h3>Deployment history</h3><ul>{project.history.map((event,i) => <li key={i}><Status state={event.status}/>{event.at ? time.format(event.at) : 'Date not recorded'}</li>)}</ul></>}
    </div>
  </dialog>;
}

type View = "directory" | "file";
const identity = (p: Project) => JSON.stringify([p.source === "Studio", p.owner, p.id]);

export default function Projects({ account }: { account: string }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All statuses");
  const [descending, setDescending] = useState(true);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Project | null>(null);
  const [message, setMessage] = useState("");
  const [expired, setExpired] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const request = useRef(0);
  const active = useRef<AbortController | null>(null);
  const storageKey = projectKeyFor(account);

  const sync = useCallback(async () => {
    const version = ++request.current;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 12000);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/projects", { cache: "no-store", signal: controller.signal });
      if (version !== request.current) return;
      const denied = response.status === 401 || response.status === 403;
      if (!response.ok && !denied) throw new Error();
      const data = denied ? null : await response.json();
      if (version !== request.current) return;
      if (denied || data?.account !== account) {
        setExpired(true);
        setView(null);
        setProjects([]);
        setSelected(null);
        setMessage("Sign in with the platform owner account to continue.");
        return;
      }
      if (!Array.isArray(data.projects) || typeof data.owner !== "string") throw new Error();
      let local: unknown;
      try { local = JSON.parse(localStorage.getItem(storageKey) ?? "[]"); }
      catch { local = null; }
      const result = mergeProjects(data.projects, data.owner, local);
      setProjects(result.projects);
      setExpired(false);
      setView("directory");
      setSelected(previous => previous ? result.projects.find(p => identity(p) === identity(previous)) ?? null : null);
      if (result.damaged) setMessage("Some projects saved in this browser could not be read. Your files are unchanged.");
    } catch {
      if (version === request.current) setMessage("Couldn’t refresh projects. Check your connection and try again.");
    } finally {
      window.clearTimeout(timeout);
      if (version === request.current) setBusy(false);
    }
  }, [account, storageKey]);

  useEffect(() => {
    void sync();
    return () => { request.current++; active.current?.abort(); };
  }, [sync]);

  useEffect(() => {
    if (view !== "directory") return;
    function changed(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) void sync();
    }
    function restored(event: PageTransitionEvent) {
      if (event.persisted) void sync();
    }
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", restored);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", restored);
    };
  }, [view, storageKey, sync]);

  async function load(file: File) {
    const version = ++request.current;
    active.current?.abort();
    setBusy(true);
    setMessage("Opening backup…");
    try {
      const records = await readProjectFile(file);
      if (version !== request.current) return;
      setProjects(records);
      setView("file");
      setSelected(null);
      setPage(0);
      setMessage("");
    } catch {
      if (version === request.current) setMessage("Couldn’t read that backup. Choose a UseByDev JSON backup up to 100 MB.");
    } finally {
      if (version === request.current) setBusy(false);
    }
  }

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return projects.filter(p => (filter === "All statuses" || p.status === (filter === "Needs attention" ? "Failed" : filter))
      && [p.name, p.owner, p.id].some(value => value.toLowerCase().includes(term)))
      .sort((a,b) => {
        if (!a.updated || !b.updated) return Number(Boolean(b.updated)) - Number(Boolean(a.updated));
        return (descending ? -1 : 1) * (a.updated - b.updated);
      });
  }, [projects, query, filter, descending]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages - 1);
  const start = current * pageSize;
  const rows = filtered.slice(start, start + pageSize);
  const failed = projects.filter(p => p.status === "Failed").length;
  function reset() {
    setQuery(""); setFilter("All statuses"); setPage(0); search.current?.focus({ preventScroll: true });
  }
  function close() {
    setSelected(null);
    requestAnimationFrame(() => (trigger.current?.isConnected ? trigger.current : search.current)?.focus({ preventScroll: true }));
  }

  return <section className="pj" aria-label="Project directory">
    <div className="pj-tools">
      <div className="pj-search"><Search size={17} aria-hidden /><input ref={search} type="search" aria-label="Search projects"
        placeholder="Search by project or owner" value={query} onChange={e => { setQuery(e.target.value); setPage(0); }}/></div>
      <button className="pj-attention" aria-pressed={filter === "Needs attention"} onClick={() => {
        setFilter(filter === "Needs attention" ? "All statuses" : "Needs attention"); setPage(0);
      }}>Needs attention <span>{view ? failed : "–"}</span></button>
      <select aria-label="Filter by deployment" value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>
        {["All statuses", "Live", "Draft", "Failed", "Unknown", "Needs attention"].map(value => <option key={value}>{value}</option>)}
      </select>
    </div>
    <div className="pj-columns pj-head"><span>Project</span><span>Owner</span><span>Deployment</span>
      <button onClick={() => { setDescending(v => !v); setPage(0); }} aria-label={descending ? "Last updated, newest first" : "Last updated, oldest first"}>
        Last updated {descending ? <ArrowDown size={14}/> : <ArrowUp size={14}/>}
      </button>
    </div>
    <div className="pj-rows" aria-busy={busy}>{rows.map(project =>
      <button className="pj-columns pj-row" key={identity(project)} aria-haspopup="dialog"
        onClick={e => { trigger.current = e.currentTarget; setSelected(project); }}>
        <span className="pj-name"><Preview project={project}/><strong>{project.name}</strong></span>
        <span className="pj-owner">{project.owner || "Not recorded"}</span>
        <Status state={project.status}/>
        <span className="pj-date">{project.updated ? date.format(project.updated) : "Not recorded"}</span>
        <ChevronRight size={16} className="pj-arrow"/>
      </button>)}</div>
    {!rows.length && <div className="pj-empty">
      <FolderOpen size={32} aria-hidden />
      {!view ? <>
        <h2>{busy ? "Loading projects…" : expired ? "Owner sign-in required" : "Projects unavailable"}</h2>
        {expired && <a href={projectsPath}>Sign in again</a>}
      </> : !projects.length ? <>
        <h2>{view === "file" ? "No projects in this backup" : "No projects yet"}</h2>
        <p>{view === "file" ? "Try a different backup or return to the directory." :
          "Projects saved only on another device or site stay there. Open an exported backup to view them here."}</p>
      </> : <>
        <h2>{!query.trim() && filter === "Needs attention" ? "No failed deployments" : "No matching projects"}</h2>
        <button onClick={reset}>Clear filters</button>
      </>}
    </div>}
    <footer className="pj-footer">
      <span aria-live="polite">{view ? filtered.length ? `${start + 1}–${start + rows.length} of ${filtered.length} project${filtered.length === 1 ? "" : "s"}` : "0 projects" : "Read only"}</span>
      {pages > 1 && <div className="pj-pages">
        <button aria-label="Previous page" disabled={!current} onClick={() => setPage(current - 1)}><ChevronLeft size={16}/></button>
        {current + 1} / {pages}
        <button aria-label="Next page" disabled={current === pages - 1} onClick={() => setPage(current + 1)}><ChevronRight size={16}/></button>
      </div>}
      <input ref={input} type="file" hidden accept=".json,application/json" aria-label="Choose project backup" onChange={e => {
        const file = e.target.files?.[0]; e.target.value = ""; if (file) void load(file);
      }}/>
      <button onClick={() => void sync()}>{view === "file" ? "Show directory" : "Refresh"}</button>
      <button onClick={() => input.current?.click()}><FileUp size={15} aria-hidden />Open backup</button>
    </footer>
    <div className="pj-message" role="status">{message || (busy ? "Refreshing projects…" :
      view === "file" ? "Viewing a backup file in this tab. Nothing was uploaded." :
        "Read only. Includes account backups, Studio sites and your projects saved in this browser.")}</div>
    {selected && <Details key={identity(selected)} project={selected} close={close}/>}
  </section>;
}
