import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useProjectStorage } from "../build/project-scope";
import { downloadProjectBackup } from "../build/project-backup";
import { backupNow, draftFor, option, restoreBackup } from "./cloud-backup";
import { call, failure } from "./client";
import type { BackupInfo, Design, Lead, Member } from "./model";

export function Backups({user,items,refresh}:{user:string;items:BackupInfo[];refresh:()=>void}) {
  const store=useProjectStorage();
  const key=store.projectStorageKey!;
  const [automatic,setAutomatic]=useState(false);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const [versions,setVersions]=useState<BackupInfo[]>([]);
  const [older,setOlder]=useState<{id:string;name:string}[]>([]);
  const locked=useRef(false);
  useEffect(()=>{
    try {
      setAutomatic(localStorage.getItem(option(key))==="yes");
      setOlder(store.loadProjects().projects.filter(p=>localStorage.getItem("usebydev.project-composer."+p.id) && !localStorage.getItem(draftFor(key,p.id))));
    } catch {setStatus("Browser storage is unavailable.");}
    function notify(event:Event) {
      const {account,text}=(event as CustomEvent).detail;
      if (user===account && !locked.current && localStorage.getItem(option(key))==="yes") setStatus(text);
    }
    function complete(event:Event) {
      if ((event as CustomEvent).detail===user && !locked.current) refresh();
    }
    window.addEventListener("usebydev:backup-status",notify);
    window.addEventListener("usebydev:backup-complete",complete);
    return ()=>{
      window.removeEventListener("usebydev:backup-status",notify);
      window.removeEventListener("usebydev:backup-complete",complete);
    };
  },[key,store,user,refresh]);

  async function run(task:()=>Promise<string>,reload=true){
    if(locked.current)return;
    locked.current=true;setBusy(true);
    try {setStatus(await task());if(reload)refresh();}
    catch(e){setStatus(failure(e));}
    finally {setBusy(false);locked.current=false;}
  }
  return <>
    <h2>Project backups</h2>
    <p>Save your signed-in Build projects, files, plans and editor drafts to your account. Guest projects stay on this browser. Only back up projects you own. Remove any private credentials first.</p>
    <div className="st-actions">
      <button disabled={busy} className="st-primary" onClick={()=>run(async()=>{const n=await backupNow(user,key);return n? n+" projects checked. Backups are up to date.":"No projects to back up on this device.";})}>Back up now</button>
      <button disabled={busy} onClick={()=>run(async()=>{const {count}=downloadProjectBackup(store);return count+" projects exported.";},false)}>Export local projects</button>
      <label className="st-check"><input type="checkbox" checked={automatic} disabled={busy} onChange={e=>{
        const next=e.target.checked;
        try{
          localStorage.setItem(option(key),next?"yes":"no");setAutomatic(next);
          window.dispatchEvent(new Event("usebydev:backup-request"));
          setStatus(next?"Automatic backup enabled.":"Automatic backup paused. Account copies are unchanged.");
        }catch{setStatus("Couldn’t change this setting.");}
      }}/>Automatic backup on this browser</label>
    </div>
    <p className="st-notice" role="status">{busy?"Working…":status}</p>
    {older.length>0&&<details><summary>Older editor drafts</summary><p>Older drafts have no recorded account. Copy only your own text.</p>
      {older.map(p=><button key={p.id} onClick={()=>run(async()=>{
        const text=localStorage.getItem("usebydev.project-composer."+p.id);
        if(text && !localStorage.getItem(draftFor(key,p.id))) localStorage.setItem(draftFor(key,p.id),text);
        setOlder(list=>list.filter(i=>i.id!==p.id));
        window.dispatchEvent(new Event("usebydev:backup-request"));
        return "Your original draft remains on this device.";
      },false)}>Copy draft · {p.name}</button>)}</details>}
    <h3>Account copies</h3>
    <p>Up to 20 versions per project. Restoring keeps your existing work. A different version is restored as a separate copy in <Link href="/build#build-projects">My projects</Link>.</p>
    {!items.length && <p>No account backups yet.</p>}
    {items.map(item=><div key={item.id} className="st-box">
      <div className="st-row"><div><strong>{item.name}</strong><small>v{item.version} · {new Date(item.updated).toLocaleString()}</small></div>
        <div className="st-actions">
          <button disabled={busy} onClick={()=>run(async()=>{setVersions(await call(user,"backupHistory",{id:item.id}));return "Choose a version below.";},false)}>Versions</button>
          <button disabled={busy} onClick={()=>run(()=>restoreBackup(store,item))}>Restore</button>
        </div>
      </div>
      {versions.filter(v=>v.id===item.id).map(v=><div className="st-row" key={v.version}>
        <small>{new Date(v.updated).toLocaleString()}</small>
        <button disabled={busy} onClick={()=>run(()=>restoreBackup(store,v))}>Restore v{v.version}</button>
      </div>)}
    </div>)}
  </>;
}

export function Management({user,site,inbox}:{user:string;site:Design;inbox:boolean}) {
  const [leads,setLeads]=useState<Lead[]>([]);
  const [members,setMembers]=useState<Member[]>([]);
  const [email,setEmail]=useState("");
  const [role,setRole]=useState("viewer");
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const generation=useRef(0);
  const lock=useRef(false);
  async function run(data?:Record<string,string>){
    if(lock.current)return;
    const seq=++generation.current;
    lock.current=true;setBusy(true);
    try {
      const action=inbox?(data?"status":"inbox"):(data?"share":"members");
      const result=await call<Lead[]|Member[]>(user,action,{id:site.id,...data});
      if(seq!==generation.current)return;
      if(inbox)setLeads(result as Lead[]);else setMembers(result as Member[]);
      setLoaded(true);
      if(data && !inbox && data.access!=="remove")setEmail("");
      setStatus(data?"Saved.":result.length?"":inbox?"No enquiries yet.":"Only you have access.");
    } catch(e){if(seq===generation.current)setStatus(failure(e));}
    finally {if(seq===generation.current){lock.current=false;setBusy(false);}}
  }
  useEffect(()=>{
    void run();
    return ()=>{generation.current++;lock.current=false;};
  },[]);

  return <>
    {!inbox && <>
      <p>Share the Studio design with a verified UseByDev member. Editors can change the draft and restore versions. Only the owner can publish or see enquiries.</p>
      <form className="st-actions" onSubmit={e=>{e.preventDefault();void run({email,access:role});}}>
        <label>Email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required disabled={busy}/></label>
        <label>Access<select disabled={busy} value={role} onChange={e=>setRole(e.target.value)}><option value="viewer">View</option><option value="editor">Edit</option></select></label>
        <button disabled={busy}>Grant access</button>
      </form>
    </>}
    <div className="st-row"><span role="status">{busy?(loaded?"Updating…":"Loading…"):status}</span><button disabled={busy} onClick={()=>run()}>Refresh</button></div>
    {inbox ? leads.map(l=><article key={l.id} className="st-box">
      <div className="st-row"><div><strong>{l.name}</strong><small>{l.email} · {new Date(l.created).toLocaleString()}</small></div>
        <select aria-label={"Status for "+l.name} disabled={busy} value={l.status} onChange={e=>run({lead:l.id,status:e.target.value})}>
          {["New","Contacted","Closed"].map(s=><option key={s}>{s}</option>)}
        </select>
      </div>
      <p>{l.message}</p>
    </article>) : members.map(m=><div key={m.email} className="st-row">
      <span>{m.email} · {m.access}</span><button disabled={busy} onClick={()=>run({email:m.email,access:"remove"})}>Remove access</button>
    </div>)}
  </>;
}
