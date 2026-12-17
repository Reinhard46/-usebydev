import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Monitor, Smartphone, Undo2, ArrowLeft, ExternalLink, Download } from "lucide-react";
import { call, failure } from "./client";
import { readSite, themes, Issue } from "./model";
import type { Design, Site } from "./model";
import { renderSite } from "./render";

function download(blob: Blob, name: string) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);
  a.download=name;
  a.click();
  window.setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

async function exportSite(format: string, site: Site, url: string) {
  if (format==="Website") return download(new Blob([renderSite(site,{contact:url})],{type:"text/html"}),"index.html");
  const [{zipSync,strToU8},{ios,android}]=await Promise.all([import("fflate"),import("./native")]);
  const source=format==="iOS" ? ios(site,url) : android(site,url);
  const files=Object.fromEntries(Object.entries(source).map(([path,text])=>[path,strToU8(text)]));
  download(new Blob([new Uint8Array(zipSync(files))],{type:"application/zip"}),"UseByDev-"+format+".zip");
}

function Preview({site,mobile}:{site:Site;mobile:boolean}) {
  const frame=useRef<HTMLIFrameElement>(null);
  const [initial]=useState(()=>renderSite(site));
  // Keep the same document and scroll position while editing, including changes to the theme.
  function paint(){
    const doc=frame.current?.contentDocument;
    if(!doc?.querySelector("main"))return;
    const next=new DOMParser().parseFromString(renderSite(site),"text/html");
    doc.body.className=next.body.className;
    for(const selector of ["style","title","header strong","header span","h1",".intro p",".intro a","footer","ol"]) {
      const old=doc.querySelector(selector), fresh=next.querySelector(selector);
      if(old && fresh && !old.isEqualNode(fresh)) old.replaceWith(doc.importNode(fresh,true));
    }
  }
  useLayoutEffect(paint,[site]);
  return <iframe ref={frame} sandbox="allow-same-origin" title="Website preview" srcDoc={initial} onLoad={paint} data-mobile={mobile}/>;
}

type Props = {
  initial: Design;
  user: string;
  onClose: () => void;
  onSaved: (design: Design) => void;
};

export default function Editor({initial,user,onClose,onSaved}:Props) {
  const [saved,setSaved]=useState(initial);
  const [site,setSite]=useState(initial.site);
  const [mobile,setMobile]=useState(false);
  const [undo,setUndo]=useState<Site[]>([]);
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState("");
  const [history,setHistory]=useState<{version:number;created:number}[]>();
  const [confirm,setConfirm]=useState("");
  const [conflict,setConflict]=useState(false);
  const [instruction,setInstruction]=useState("");
  const lock=useRef(false);
  const request=useRef("");
  const dirty=JSON.stringify(site)!==JSON.stringify(saved.site);
  const owner=saved.role==="owner", view=saved.role==="viewer";
  const path="/sites/"+saved.id;
  const draftKey="usebydev.studio."+user+"."+saved.id;
  const [recovery,setRecovery]=useState<Site>();
  useEffect(()=>{
    try {
      const item=localStorage.getItem(draftKey);
      if (!item) return;
      const draft=JSON.parse(item) as {site:Site;version:number};
      if((draft.site.phone!==undefined && typeof draft.site.phone!=="string")||!Array.isArray(draft.site.services)||!draft.site.services.every(s=>typeof s==="string")||
        (["theme","name","heading","summary","area","action","accent"] as const).some(k=>typeof draft.site[k]!=="string"))return;
      if (JSON.stringify(draft.site)!==JSON.stringify(initial.site)) {
        setRecovery(draft.site);
        if(draft.version!==initial.version){setConflict(true);setStatus("A newer version is saved. Review this draft as a separate copy.");}
      }
    } catch { setStatus("This device couldn’t read a previous draft."); }
  },[draftKey,initial.site]);

  useEffect(()=>{
    if (!dirty) return;
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true;};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty]);

  function update(next: Site) {
    if (view || lock.current) return;
    if (JSON.stringify(site)===JSON.stringify(next)) return;
    setUndo(current=>[...current.slice(-49),site]);
    setSite(next);
    setStatus("");
    setConfirm("");
    try {
      if (JSON.stringify(saved.site)===JSON.stringify(next)) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey,JSON.stringify({version:saved.version,site:next}));
    }
    catch { setStatus("Local draft storage is unavailable. Save before leaving."); }
  }
  function goBack() {
    if (lock.current) return;
    if (dirty && confirm!=="leave") {setConfirm("leave");setStatus("Save your edits or choose Discard and leave.");return;}
    if (dirty) try {localStorage.removeItem(draftKey);} catch {}
    onClose();
  }

  async function act(action:string, extra:object={}) {
    if (lock.current) return;
    lock.current=true;setBusy(action);setStatus("");setConfirm("");
    try {
      if(!request.current) request.current=crypto.randomUUID();
      const base={id:saved.id,version:saved.version,...extra};
      if(action==="history") {
        setHistory(await call(user,"history",base));return;
      }
      if(["Website","Android","iOS"].includes(action)) {
        await exportSite(action,readSite(site),location.origin+path+"#enquiry");
        setStatus("Download ready. The enquiry button opens the published site.");return;
      }
      const result=await call<Design>(user,action,action==="save"||action==="create"
        ? {...base,site:readSite(site),request:request.current} : base);
      if (action==="create") {
        try {localStorage.removeItem(draftKey);} catch {}
        onSaved(result);onClose();return;
      }
      if(action==="save"||action==="restore") {
        try {localStorage.removeItem(draftKey);} catch {}
        setSite(result.site);setRecovery(undefined);setHistory(prev=>prev && [{version:result.version,created:Date.now()},...prev.filter(h=>h.version!==result.version)]);setUndo([]);
      }
      setSaved(result);
      setStatus(action==="publish" ? "Your site is live." : action==="unpublish" ? "Your site is offline." :
        action==="list" ? result.listed ? "Listed in Community." : "Removed from Community." :
        "Version "+result.version+" saved. Publish to update the live site.");
      onSaved(result);
    } catch(error) {
      if(error instanceof Issue && error.status===409) setConflict(true);
      setStatus(failure(error));
    } finally { lock.current=false;setBusy(""); }
  }

  function apply() {
    const command=instruction.trim().replace(/[.]+$/,"");
    const match=command.match(/^(?:change|set|update|rename) (?:the )?(?:main )?(button|headline|name|area|description|heading|colour|color)(?: text)? to ["“‘']?(.+?)["”’']?$/i);
    const service=command.match(/^add (?:a )?service[: ]+(.+)$/i);
    if(service) update({...site,services:[...site.services,service[1]]});
    else if (match) {
      const key:Record<string,keyof Site>={button:"action",headline:"heading",heading:"heading",name:"name",area:"area",description:"summary",colour:"accent",color:"accent"};
      const name=key[match[1].toLowerCase()];
      const colours:Record<string,string>={red:"#992f32",blue:"#254a98",green:"#196758",purple:"#604496",black:"#121417",orange:"#b24a17"};
      const value=name==="accent" ? colours[match[2].toLowerCase()]??match[2] : match[2];
      if(name==="accent" && !/^#[a-f\d]{6}$/i.test(value)){setStatus("Choose a named colour or a six-digit hex code.");return;}
      update({...site,[name]:value});
    } else {setStatus("Try “Change the main button to Request a quote” or “Add service Window cleaning”.");return;}
    setInstruction("");setStatus("Preview updated. Choose Undo to reverse the change.");
  }

  return <>
    <div className="st-editor-bar">
    <header className="st-head">
      <button onClick={goBack} disabled={!!busy}><ArrowLeft/>{confirm==="leave"?"Discard and leave":"Saved websites"}</button>
      <span>Version {saved.version} · {saved.live?"Live v"+saved.live:"Private draft"}</span>
      <div className="st-actions">
        {!view && <button type="button" disabled={!undo.length || !!busy} onClick={()=>{const last=undo.at(-1);if(last){update(last);setUndo(undo.slice(0,-1));}}}><Undo2/>Undo</button>}
        {!view && <button className="st-primary" style={{visibility:dirty?"visible":"hidden"}} disabled={!!busy||!dirty} onClick={()=>act(conflict?"create":"save")}>{conflict?"Save a separate copy":"Save changes"}</button>}
        {owner && <button className="st-primary" disabled={!!busy||dirty||!!recovery||saved.live===saved.version||conflict}
          onClick={()=>{if(confirm==="publish") void act("publish"); else {setConfirm("publish");setStatus("Check the business details. Confirm to publish this version to the public web.");}}}>{confirm==="publish"?"Confirm publish":saved.live===saved.version?"Published":saved.live?"Publish update":"Publish"}</button>}
      </div>
    </header>
    <div className="st-notice" role="status">{busy?"Working…":status || (dirty?"Unsaved changes":view?"View only":"")}</div>
    </div>
    {recovery && !view && <div className="st-actions">A local draft is available.
      <button onClick={()=>{update(recovery);setRecovery(undefined);}}>Review draft</button>
      <button onClick={()=>{try{localStorage.removeItem(draftKey);}catch{}setRecovery(undefined);setConflict(false);setStatus("");}}>Dismiss</button></div>}
    <div className="st-editor">
      <div className="st-preview">
        <div className="st-actions">
          <button onClick={()=>setMobile(false)} aria-pressed={!mobile}><Monitor/>Desktop</button>
          <button onClick={()=>setMobile(true)} aria-pressed={mobile}><Smartphone/>Mobile</button>
          {saved.live && <a href={path} target="_blank" rel="noreferrer">View live <ExternalLink/></a>}
        </div>
        <Preview site={site} mobile={mobile}/>
      </div>
      <div className="st-options">
        <fieldset disabled={!!busy||view||!!recovery}>
          <legend>Site details</legend>
          <label>Template<select value={site.theme} onChange={e=>update({...site,theme:e.target.value as Site["theme"]})}>{themes.map(t=><option key={t} value={t}>{t[0].toUpperCase()+t.slice(1)}</option>)}</select></label>
          {([["name","Business name"],["heading","Headline"],["summary","Introduction"],["area","Service area"],["phone","Public phone (optional)"],["action","Enquiry button"],["accent","Accent colour"]] as const).map(([key,label])=>
            <label key={key}>{label}{key==="summary" ? <textarea rows={4} value={site[key]??""} onChange={e=>update({...site,[key]:e.target.value})}/> :
              <input type={key==="accent"?"color":"text"} value={site[key]??""} onChange={e=>update({...site,[key]:e.target.value})}/>}</label>)}
          <label>Services · one per line<textarea rows={4} value={site.services.join("\n")} onChange={e=>update({...site,services:e.target.value.split("\n")})}/></label>
          <form onSubmit={e=>{e.preventDefault();apply();}}>
            <label>Smart edit<input placeholder="Set the headline to…" value={instruction} onChange={e=>setInstruction(e.target.value)}/></label>
            <small>Local commands for the button, headline, name, area, description, colour or a new service.</small>
            <button disabled={!instruction.trim()}>Apply to preview</button>
          </form>
        </fieldset>
        {!view && <details onToggle={e=>{if(e.currentTarget.open) void act("history");}}>
          <summary>Version history</summary>
          {dirty && <p>Save your edits before restoring a version.</p>}
          {history?.map(h=><div className="st-row" key={h.version}>
            <span>v{h.version} · {new Date(h.created).toLocaleDateString()}</span>
            <button disabled={!!busy||dirty||!!recovery||h.version===saved.version} onClick={()=>act("restore",{restore:h.version})}>Restore</button>
          </div>)}
          <button disabled={!!busy} onClick={()=>act("history")}>Refresh history</button>
        </details>}
        {owner && <details>
          <summary>Hosting and sharing</summary>
          <p>Publishing makes these fields public. Listing in Community also lets members copy the published design.</p>
          {saved.live && <>
            <a href={path} target="_blank" rel="noreferrer">{path}</a>
            <button disabled={!!busy||dirty} onClick={()=>act("list",{listed:!saved.listed})}>{saved.listed?"Remove from Community":"List in Community"}</button>
            <button disabled={!!busy||dirty} onClick={()=>confirm==="offline"?act("unpublish"):setConfirm("offline")}>{confirm==="offline"?"Confirm unpublish":"Unpublish"}</button>
          </>}
        </details>}
        {owner && <details>
          <summary>Download source</summary>
          <p>Publish the saved version first. The standalone website and native apps open its live enquiry form.</p>
          <div className="st-actions">{["Website","iOS","Android"].map(f=><button key={f} disabled={!!busy||dirty||saved.live!==saved.version} onClick={()=>act(f)}><Download/>{f}</button>)}</div>
        </details>}
      </div>
    </div>
  </>;
}
