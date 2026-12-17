"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Plus, RefreshCw, Star } from "lucide-react";
import ProjectScope, { useProjectStorage } from "../build/project-scope";
import { call, failure } from "./client";
import { examples, fromBrief, readSite, themes, ink } from "./model";
import type { AdminReport, Design, Overview, Site, Theme } from "./model";
import Editor from "./editor";
import { Backups, Management } from "./panels";
import "./studio.css";

const tabs=["Sites","Backups","Enquiries","Team","Community","Usage"];
const titles={cleaning:"Cleaning",salon:"Hair & beauty",studio:"Creative studio",trades:"Home services"};
const back=<Link href="/build"><ArrowLeft/>Back to Build</Link>;

function Admin({user}:{user:string}) {
  const [report,setReport]=useState<AdminReport>();
  const [status,setStatus]=useState("");
  const [filter,setFilter]=useState("");
  const [busy,setBusy]=useState(false);
  const pending=useRef<AbortController|null>(null);
  const refresh=useCallback(async(search:string,change?:{customer:string;status:string})=>{
    pending.current?.abort();
    const controller=new AbortController();
    pending.current=controller;
    setBusy(true);
    setStatus(change?"Saving…":"Loading activity…");
    try{
      const data=await call<AdminReport>(user,change?"followup":"admin",{filter:search,...change},controller.signal);
      if(controller.signal.aborted)return;
      setReport(data);setStatus(change?"Follow-up saved.":"");
    }catch(e){if(!controller.signal.aborted)setStatus(failure(e));}
    finally {if(!controller.signal.aborted)setBusy(false);}
  },[user]);
  useEffect(()=>{
    void refresh("");
    return ()=>pending.current?.abort();
  },[refresh]);
  return <>
    <h2>Platform activity</h2>
    <form className="st-actions" onSubmit={e=>{e.preventDefault();void refresh(filter);}}>
      <label>Search accounts by name<input type="search" value={filter} maxLength={80} onChange={e=>setFilter(e.target.value)}/></label>
      <button disabled={busy}>Refresh report</button>
    </form>
    <div role="status" className="st-notice">{status}</div>
    {report && <>
      <p>{report.accounts} accounts · {report.websites} sites · {report.published} published · {report.enquiries} enquiries</p>
      <h3>Recent accounts</h3>
      <p>Track follow-up for up to 100 matching accounts. Changing the status sends no messages.</p>
      {!report.customers.length && <p>No accounts found.</p>}
      {report.customers.map(c=><div className="st-row" key={c.id}>
        <span>{c.name} · {c.sites} sites</span>
        <select disabled={busy} aria-label={"Follow-up for "+c.name} value={c.status}
          onChange={e=>void refresh(filter,{customer:c.id,status:e.target.value})}>
          {["None","Follow up","Resolved"].map(s=><option key={s}>{s}</option>)}
        </select>
      </div>)}
    </>}
  </>;
}

function Sample({site}:{site:Site}) {
  return <div className={"st-sample st-"+site.theme} style={{background:site.accent,color:ink(site.accent)}}>
    <span>{site.name}</span><strong>{site.heading}</strong><span>{site.action} →</span>
  </div>;
}

function Dashboard({user}:{user:string}){
  const store=useProjectStorage();
  const [items,setItems]=useState<{id:string;name:string;prompt:string}[]>([]);
  const [tab,setTab]=useState(tabs[0]);
  const [overview,setOverview]=useState<Overview>();
  const [open,setOpen]=useState<Design>();
  const [selected,setSelected]=useState("");
  const [project,setProject]=useState("");
  const [brief,setBrief]=useState("");
  const [theme,setTheme]=useState<Theme>();
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [status,setStatus]=useState("");
  const [error,setError]=useState("");
  const pending=useRef<AbortController|null>(null);
  const request=useRef({id:"",data:""});
  const lock=useRef(false);
  const refresh=useCallback(async()=>{
    pending.current?.abort();
    const controller=new AbortController();
    pending.current=controller;
    setLoading(true);
    try {
      const result=await call<Overview>(user,"overview",{},controller.signal);
      if(controller.signal.aborted)return;
      setOverview(result);setError("");
      setItems(store.loadProjects().projects);
    }catch(e){if(!controller.signal.aborted)setError(failure(e));}
    finally {if(!controller.signal.aborted)setLoading(false);}
  },[store,user]);
  useEffect(()=>{
    const id=new URLSearchParams(location.search).get("project");
    const local=store.loadProjects().projects;
    setItems(local);
    const item=local.find(p=>p.id===id);
    if(item){setProject(item.id);setBrief(item.prompt);}
    void refresh();
    return ()=>pending.current?.abort();
  },[refresh,store]);
  const owned=overview?.designs.filter(d=>d.role==="owner")??[];
  const current=owned.find(d=>d.id===selected)??owned[0];
  const usage=overview?.usage;
  const draft=fromBrief(brief,theme);
  const copyDesign=(source:Site)=>{
    // Never copy a different business’s phone number into a new site.
    const copy={...source};
    delete copy.phone;
    create(copy);
  };
  function enter(site:Design) {
    setOpen(site);setStatus("");setBrief("");setProject("");setTheme(undefined);
  }
  async function run(task:()=>Promise<void>){
    if(lock.current)return;
    lock.current=true;setBusy(true);setStatus("");
    try{await task();}catch(e){setStatus(failure(e));}
    finally{lock.current=false;setBusy(false);}
  }
  function create(site:Site){
    void run(async()=>{
      const checked=readSite(site),data=JSON.stringify(checked);
      if(request.current.data!==data) request.current={id:crypto.randomUUID(),data};
      const result=await call<Design>(user,"create",{site:checked,request:request.current.id});
      request.current={id:"",data:""};
      enter(result);
    });
  }

  if(open)return <Editor key={open.id} user={user} initial={open} onClose={()=>{setOpen(undefined);setTab("Sites");void refresh();}}
    onSaved={updated=>setOverview(old=>old && {...old,designs:[updated,...old.designs.filter(d=>d.id!==updated.id)]})}/>;

  return <>
    <header className="st-head">{back}<h1>Studio</h1>
      <button aria-label="Refresh Studio" disabled={busy||loading} onClick={()=>{setStatus("");void refresh();}}><RefreshCw/></button>
    </header>
    <nav aria-label="Studio sections">{(overview?.admin?[...tabs,"Admin"]:tabs).map(t=>
      <button key={t} aria-pressed={tab===t} disabled={busy} onClick={()=>{setTab(t);setStatus("");if(t==="Backups"||t==="Usage")void refresh();}}>{t}</button>)}</nav>
    <div role="status" className="st-notice">{error || status || (busy?"Working…":loading?"Updating Studio…":"")}</div>
    {error && <button onClick={refresh} disabled={loading}>Retry</button>}
    {tab==="Sites" && <>
      <form className="st-box st-intro" onSubmit={e=>{e.preventDefault();create(draft);}}>
        <div>
          <h2>Start a website</h2>
          <p>Describe your business or start from a Build brief. Studio creates a separate draft using a template. Review the sample details before publishing.</p>
          {items.length>0 && <label>Build project<select value={project} disabled={busy} onChange={e=>{
            const id=e.target.value;setProject(id);setBrief(items.find(p=>p.id===id)?.prompt??"");setTheme(undefined);
          }}><option value="">New brief</option>{items.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
          <label>Business description<textarea value={brief} rows={3} disabled={busy}
            placeholder="A cleaning company called Fern in York offering regular cleans and deep cleans"
            onChange={e=>setBrief(e.target.value)}/></label>
          <div className="st-actions">
            <label>Template<select value={theme??""} disabled={busy} onChange={e=>setTheme(e.target.value as Theme||undefined)}>
              <option value="">Automatic</option>{themes.map(t=><option key={t} value={t}>{titles[t]}</option>)}
            </select></label>
            <button disabled={busy||!overview} className="st-primary"><Plus/>Create draft</button>
          </div>
        </div>
        <div><Sample site={draft}/><small>{titles[draft.theme]} · {draft.area}</small></div>
      </form>
      <h2>My sites</h2>
      {overview && !overview.designs.length && <p>Your saved designs and sites shared with you will appear here.</p>}
      <div className="st-grid">{overview?.designs.map(d=><article className="st-box" key={d.id}>
        <h3>{d.site.name}</h3>
        <p>{d.role} · v{d.version} · {d.live?"Live v"+d.live:"Private draft"}</p>
        <div className="st-actions">
          <button onClick={()=>setOpen(d)} disabled={busy}>{d.role==="viewer"?"View site":"Open editor"}<ArrowRight/></button>
          {d.live && <a href={"/sites/"+d.id} target="_blank" rel="noreferrer">Live site <ExternalLink/></a>}
        </div>
      </article>)}</div>
    </>}
    {overview && tab==="Backups" && <Backups user={user} items={overview.backups} refresh={refresh}/>}
    {overview && (tab==="Enquiries"||tab==="Team") && <>
      <h2>{tab}</h2>
      {current ? <>
        <label>Website<select value={current.id} onChange={e=>setSelected(e.target.value)}>{owned.map(d=><option key={d.id} value={d.id}>{d.site.name}</option>)}</select></label>
        <Management key={tab+current.id} user={user} site={current} inbox={tab==="Enquiries"}/>
      </>:<p>Create your first Studio site to get started.</p>}
    </>}
    {overview && tab==="Community" && <>
      <h2>Community designs</h2>
      <p>Copy a published design into a new private draft. Enquiries and team details stay with the owner.</p>
      {!overview.gallery.length && <p>No designs have been shared yet. List your published site under Hosting and sharing.</p>}
      <div className="st-grid">{overview.gallery.map(entry=><article className="st-box" key={entry.id}>
        <Sample site={entry.site}/>
        <div className="st-actions">
          <a href={"/sites/"+entry.id} target="_blank" rel="noreferrer">Visit <ExternalLink/></a>
          <button aria-label={"Star "+entry.site.name} aria-pressed={entry.liked} disabled={busy||loading} onClick={()=>run(async()=>{
            const gallery=await call<Overview["gallery"]>(user,"like",{id:entry.id,liked:!entry.liked});
            setOverview(prev=>prev && {...prev,gallery});
          })}><Star/>{entry.stars}</button>
          <button disabled={busy} onClick={()=>copyDesign(entry.site)}>Use design</button>
        </div>
      </article>)}</div>
    </>}
    {usage && tab==="Usage" && <>
      <h2>Account usage</h2>
      <div className="st-grid">
        <div className="st-box"><h3>Studio sites</h3>{usage.sites} of 100 sites · {usage.published} published</div>
        <div className="st-box"><h3>Project backups</h3>{usage.versions} versions · {(usage.bytes/1048576).toFixed(2)} of 100 MB</div>
      </div>
    </>}
    {overview?.admin && tab==="Admin" && <Admin user={user}/>}
  </>;
}

function Workspace(){
  const {userId}=useProjectStorage();
  return userId?<Dashboard user={userId}/>:<>{back}<h1>Studio</h1>
    <p>Sign in to UseByDev to create a website, publish or back up your projects.</p><Link href="/">Go to UseByDev</Link></>;
}

export default function Studio(){
  return <main className="st-shell"><div className="st-content"><ProjectScope><Workspace/></ProjectScope></div></main>;
}
