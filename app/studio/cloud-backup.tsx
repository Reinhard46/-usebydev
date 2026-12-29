"use client";

import { useEffect } from "react";
import { inspectProjects } from "../build/project-backup";
import type { ProjectStore, Project } from "../build/project-data";
import { call, failure } from "./client";
import type { BackupInfo } from "./model";
import { Issue } from "./model";

export const option = (key: string) => key+".cloud.enabled";
const marker = (key: string,id: string) => key+".cloud.version."+id;
export const draftFor = (key: string,id: string) => key+".draft."+id;
type Snapshot = { project: Project; draft: string };

async function checksum(data: Snapshot) {
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(data)));
  return [...new Uint8Array(bytes)].map(n=>n.toString(16).padStart(2,"0")).join("");
}

export async function accountHasCopy(key:string,id:string) {
  const saved = JSON.parse(localStorage.getItem(marker(key,id)) ?? "null") as BackupInfo | null;
  if (!saved || saved.id !== id || !Number.isSafeInteger(saved.version) || saved.version < 1) return false;
  const rows = JSON.parse(localStorage.getItem(key) ?? "[]");
  const project = inspectProjects(rows).projects.find(item => item.id === id);
  return !!project && await checksum({project,draft:localStorage.getItem(draftFor(key,id)) || ""}) === saved.digest;
}

function locked<T>(key: string, run: () => Promise<T>) {
  return navigator.locks ? navigator.locks.request("backup."+key,run) : run();
}

// Only this account's explicitly selected project store is read. Guest and legacy keys are never scanned.
export function backupNow(account: string, key: string, signal?: AbortSignal) {
  return locked(key,async () => {
    signal?.throwIfAborted();
    const original = localStorage.getItem(key);
    const drafts: [string, string][] = [];
    const rows = JSON.parse(original ?? "[]");
    if (!Array.isArray(rows)) throw new Issue("The project list couldn’t be read.");
    const { projects, damaged } = inspectProjects(rows);
    let warning = damaged ? "Some projects need repair. Keep a local recovery copy." : "";
    for (const project of projects) {
      signal?.throwIfAborted();
      if (signal && localStorage.getItem(option(key)) !== "yes") return;
      const mark = marker(key,project.id);
      const saved = JSON.parse(localStorage.getItem(mark) ?? "null") as BackupInfo | null;
      const data = { project, draft: localStorage.getItem(draftFor(key,project.id)) || "" };
      drafts.push([draftFor(key,project.id), data.draft]);
      const digest = await checksum(data);
      signal?.throwIfAborted();
      if (signal && saved?.id === project.id && saved.version > 0 && saved.digest === digest) continue;
      try {
        const result = await call<BackupInfo>(account,"backup",{data,version:saved?.version || 0},signal);
        signal?.throwIfAborted();
        if (result.id !== project.id || result.digest !== digest ||
            !Number.isSafeInteger(result.version) || result.version < 1 || result.version < (saved?.version ?? 0) ||
            (result.version === saved?.version && saved.digest !== digest)) {
          warning = "Backup could not be verified. Your local project is unchanged. Retry the backup.";
          continue;
        }
        localStorage.setItem(mark, JSON.stringify(result));
      } catch(error) {
        if (!(error instanceof Issue) || ![400,409,413].includes(error.status)) throw error;
        warning = error.status===409 ? "A newer backup exists. Restore it as a separate copy to review the differences." : error.message;
      }
    }
    // The saved snapshot must still match the current device before reporting success.
    if (warning) throw new Issue(warning);
    if (signal && (localStorage.getItem(key) !== original ||
        drafts.some(([key,text]) => (localStorage.getItem(key) || "") !== text))) {
      window.dispatchEvent(new Event("usebydev:backup-request"));
      return;
    }
    return projects.length;
  });
}

export async function restoreBackup(store: ProjectStore, info: BackupInfo) {
  const key = store.projectStorageKey, account = store.userId;
  if (!key || !account) throw new Issue("Sign in to restore your projects.");
  return locked(key,async ()=>{
    const data = await call<Snapshot>(account,"download",{id:info.id,version:info.version});
    if (info.digest !== await checksum(data) || inspectProjects([data.project]).damaged || data.project.id !== info.id)
      throw new Issue("This backup failed validation. Local projects were left untouched.");
    const {projects,persisted}=store.loadProjects();
    if (!persisted) throw new Issue("Check local storage before restoring.");
    const existing=projects.find(item=>item.id===info.id);
    if (existing && info.digest===await checksum({project:existing,draft:localStorage.getItem(draftFor(key,info.id)) || ""}))
      return "This version is already on this device.";
    const id = existing ? "copy-"+info.digest : info.id;
    if (projects.some(item=>item.id===id)) return "A copy of this version is already on this device.";
    const project = existing ? { ...data.project, id, name:data.project.name+" (restored)", publishedSite:undefined, shareWebsiteUrl:undefined, repository:undefined } : data.project;
    const draftKey=draftFor(key,id);
    const before=localStorage.getItem(draftKey);
    if (before && before!==data.draft) throw new Issue("An unsaved draft already exists for this project.");
    if (data.draft) localStorage.setItem(draftKey,data.draft);
    try {
      if (!store.restoreProjects([project]).count) throw new Issue("This project already exists.");
    } catch(error) {
      if (before===null) localStorage.removeItem(draftKey);
      throw error;
    }
    if (!existing) localStorage.setItem(marker(key,id),JSON.stringify(info));
    return existing ? "A separate copy is now in My projects." : "Restored to My projects.";
  });
}

export default function CloudBackup({account,storageKey}:{account:string;storageKey:string}) {
  useEffect(()=>{
    const lifetime=new AbortController();
    let timer=0;
    const notify=(text:string)=>window.dispatchEvent(new CustomEvent("usebydev:backup-status",{detail:{account,text}}));
    let retry = 0;
     let version = 0;
     let running = false;
     let current: AbortController | undefined;
     function schedule(delay: Event | number = 1200) {
       const id = ++version;
       clearTimeout(timer);
       if (running) {
         // A slow upload should finish before the newest snapshot is queued.
         try { if (localStorage.getItem(option(storageKey)) !== "yes") current?.abort(); }
         catch { current?.abort(); }
         return;
       }
       timer = window.setTimeout(async () => {
         if (lifetime.signal.aborted || id !== version) return;
         const request = new AbortController();
         current = request;
         running = true;
         let retryIn: number | undefined;
         try {
           if (localStorage.getItem(option(storageKey)) !== "yes") return;
           if (!navigator.onLine) { notify("Offline. Backup will resume when you reconnect."); return; }
           const count = await backupNow(account, storageKey, request.signal);
           retry = 0;
           if (!request.signal.aborted && version === id && count !== undefined &&
               localStorage.getItem(option(storageKey)) === "yes") {
             notify("");
             window.dispatchEvent(new CustomEvent("usebydev:backup-complete", { detail: account }));
           }
         } catch (error) {
           if (request.signal.aborted || version !== id) return;
           if (!(error instanceof Issue) || error.status === 429 || error.status >= 500) {
             notify("Backup delayed. Your device will retry automatically.");
             retryIn = Math.min(60000, 5000 * 2 ** Math.min(4, retry++));
           } else notify(failure(error));
         } finally {
           running = false;
           current = undefined;
           if (!lifetime.signal.aborted) {
             if (id !== version) schedule(300);
             else if (retryIn !== undefined) schedule(retryIn);
           }
         }
       }, typeof delay === "number" ? delay : 1200);
    }
    function otherTab(event: StorageEvent) {
       if (event.key === option(storageKey) || event.key === storageKey || event.key === null) schedule(300);
     }
     window.addEventListener("storage", otherTab);
     schedule();
     const events=["online","focus","usebydev:backup-request"];
    for(const event of events) window.addEventListener(event,schedule);
    return ()=>{
      lifetime.abort();
       current?.abort();
       window.removeEventListener("storage", otherTab);
      clearTimeout(timer);
      for(const event of events) window.removeEventListener(event,schedule);
    };
  },[account,storageKey]);
  return null;
}
