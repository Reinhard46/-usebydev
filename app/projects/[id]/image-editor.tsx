"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, CircleCheck, ChevronRight, ImagePlus, RotateCcw, Search, Sparkles, Trash2, Upload, X } from "lucide-react";
import type { WebsiteFile } from "../website-code-data";
import type { PreviewSelection } from "../website-selection";
import type { pageMedia } from "../website-selection-source";
import { isClip, originalCrop, type Crop, type MediaChange, type MediaItem } from "../website-media-data";
import { cropPhoto, decodePhoto, library, prepareUpload, readable } from "./media-library";
import { useProjectStorage } from "../../build/project-scope";
import ResourcePicker from "../../build/resource-picker";
import { websiteVersion } from "../../build/ai";

type PageItem = ReturnType<typeof pageMedia>[number];
export type MediaRequest = { id?: number; mode: "library" | "replace" | "crop" | "drop"; file?: File; target?: PreviewSelection };
type Props = {
  references?: MediaItem[];
  action?: { kind: "replace" | "crop" };
  files: WebsiteFile[]; request: MediaRequest; scope: string; pending: boolean; mobile: boolean;
  onMobile: (value: boolean) => void; onClose: () => void; onAsk?: () => void;
  onSelect: (item: PreviewSelection) => void; onPreview: (value?: MediaChange) => void;
  onApply: (value: MediaChange) => Promise<boolean>; onDirty: (value: boolean) => void;
  notice: string; showPreview: () => void;
};
type Draft = { version: string; path: string; item: MediaItem; alt: string; desktop: Crop; phone?: Crop; useMobileSource?: boolean; scroll: number };
function validCrop(crop: Crop) {
  return crop && ["cover","contain"].includes(crop.fit) && [0,1,16/9,4/5].includes(crop.aspect)
    && [crop.x,crop.y,crop.zoom].every(Number.isFinite) && crop.x >= 0 && crop.x <= 100
    && crop.y >= 0 && crop.y <= 100 && crop.zoom >= 1 && crop.zoom <= 3;
}
function thumbnail(item: MediaItem) {
  if (isClip(item.src)) return <video src={item.src} muted playsInline preload="metadata" />;
  return readable(item.src) ? <img src={item.src} alt="" loading="lazy"/> : <ImagePlus size={20}/>;
}
function selection(item: PageItem, scroll = 0): PreviewSelection {
  return {path:item.path, label:item.name, tag:item.tag, scroll, editable:false, hasParent:item.path.includes("."), allowsInside:false};
}
export default function ImageEditor({ action, references, files, request, scope, pending, mobile, onMobile, onClose, onAsk, onSelect, onPreview, onApply, onDirty, notice, showPreview }: Props) {
  const key = scope + ".draft";
  const base = useRef(files);
  const stale = base.current !== files;
  const { userId } = useProjectStorage();
  const [source,setSource] = useState<File>();
  const [libraryOpen,showLibrary] = useState(false);
  const [targets,setTargets] = useState<PageItem[]>([]);
  const [version,setVersion] = useState("");
  const [target,setTarget] = useState(request.target);
  const [uploads,setUploads] = useState<MediaItem[]>([]);
  const [query,setQuery] = useState("");
  const [drag,setDrag] = useState(false);
  const [reading,setReading] = useState(true);
  const [error,setError] = useState("");
  const [warning,setWarning] = useState("");
  const [item,setItem] = useState<MediaItem>();
  const [desktop,setDesktop] = useState(originalCrop);
  const [phone,setPhone] = useState<Crop>();
  const [sourceRatio,setSourceRatio] = useState(1);
  const [useMobileSource,setUseMobileSource] = useState(false);
  const focus = useRef<HTMLButtonElement>(null);
  const [alt,setAlt] = useState("");
  const [draft,setDraft] = useState<Draft>();
  const [rendered,setChange] = useState<MediaChange>();
  const change = useMemo(()=>rendered && {...rendered,alt},[rendered,alt]);
  const [before,setBefore] = useState(false);
  const [discard,setDiscard] = useState(false);
  const [remove,setRemove] = useState<MediaItem>();
  const [choosing,setChoosing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(0);
  const crop = mobile && phone ? phone : desktop;
  const file = targets.find(current => current.path === target?.path);
  const editing = !!item && !!target && !choosing;
  const clip = !!item && isClip(item.src);
  const locked = reading || pending || stale;
  const title = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const dirty = !!item && !!target;
  const [rendering,setRendering] = useState(false);
  const relativeRatio = crop.aspect ? crop.aspect / sourceRatio : 1;
  const scale = (crop.fit === "cover" ? Math.max : Math.min)(1,relativeRatio) * crop.zoom;
  const width = Math.min(1,relativeRatio / scale)*100;
  const height = Math.min(1,1 / scale)*100;
  const mobileSource = useMobileSource && file?.mobileSrc;
  const positionImage = mobile && phone && mobileSource ? mobileSource : item?.src;

  useEffect(() => {
    if (!action) return;
    setChoosing(action.kind === "replace");
    setDiscard(false);
    if (action.kind === "crop") requestAnimationFrame(()=>focus.current?.focus());
  }, [action]);

  useEffect(() => {
    title.current?.focus({preventScroll:true});
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [editing]);

  useEffect(() => {
    const seq = ++active.current;
    async function load() {
      const {pageMedia} = await import("../website-selection-source");
      const media = pageMedia(base.current);
      const stamp = await websiteVersion(base.current);
      if (seq !== active.current) return;
      setTargets(media);
      setVersion(stamp);
      const selected = media.find(entry=>entry.path === request.target?.path);
      if (selected) setAlt(selected.alt);
      try {
        const saved = JSON.parse(sessionStorage.getItem(key) ?? "null") as Draft | null;
        if (saved && saved.version === stamp && (saved.path === "" || media.some(entry => entry.path === saved.path))
          && typeof saved.item?.name === "string" && typeof saved.item.src === "string" && readable(saved.item.src)
          && typeof saved.alt === "string" && validCrop(saved.desktop) && (!saved.phone || validCrop(saved.phone))) setDraft(saved);
      } catch { setWarning("Draft recovery is unavailable in this tab."); }
      try {
        const items = await library(scope);
        if (seq !== active.current) return;
        setUploads(items);
      } catch { if (seq === active.current) setWarning("Browser storage is unavailable. Uploads will stay in this panel."); }
      if (seq !== active.current) return;
      setReading(false);
      if (request.mode === "drop") {
        if (request.file) void upload([request.file],true);
        else setError("Drop one image or clip at a time.");
      } else if (request.mode === "crop" && selected) {
        if (readable(selected.src)) choose(selected,selected);
        else setError("Upload the original file to crop this image.");
      }
    }
    void load().catch(() => {
      if (active.current === seq) { setReading(false); setError("Couldn’t load page images. Reopen Media to retry."); }
    });
    return () => { active.current++; };
  }, [scope,key,request]);

  useEffect(() => {
    onDirty(dirty);
    if (!dirty || !version || !item || !target) return;
    try {
      sessionStorage.setItem(key, JSON.stringify({version, path:target.path, item:{name:item.name,src:item.src}, alt, desktop, phone, useMobileSource, scroll:target.scroll}));
    } catch { setWarning("This draft cannot be recovered after reload. Save before leaving."); }
  }, [key,version,item,alt,desktop,phone,useMobileSource,target,dirty,onDirty]);

  useLayoutEffect(() => {
    if (!item || !target || stale) { setChange(undefined); return; }
    let stopped = false;
    setRendering(true);
    const timer = window.setTimeout(async () => {
      try {
        const photo = isClip(item.src) ? undefined : await decodePhoto(item.src);
        if (stopped) return;
        const mobilePhoto = mobileSource && phone ? await decodePhoto(mobileSource) : photo;
        if (stopped) return;
        const src = photo ? cropPhoto(photo,desktop,phone ? 132000 : 162000) : item.src;
        const mobileSrc = phone && mobilePhoto ? cropPhoto(mobilePhoto,phone,132000) : undefined;
        setChange({kind:"image", src, mobileSrc, alt:"", fit:desktop.fit});
      } catch {
        if (!stopped) { setChange(undefined); setError("Couldn’t render this image. Try another file."); }
      } finally { if (!stopped) setRendering(false); }
    }, 80);
    return () => { stopped = true; clearTimeout(timer); };
  }, [item,target,desktop,phone,stale,mobileSource]);

  useEffect(() => {
    onPreview(before || stale ? undefined : change);
  }, [onPreview,change,before,stale]);

  function clearDraft() {
    try { sessionStorage.removeItem(key); } catch { /* Session storage can be unavailable. */ }
    setDraft(undefined);
  }
  function close() {
    if (pending) return;
    if (dirty) clearDraft();
    onClose();
  }
  function choose(next: MediaItem, current = file) {
    setError(""); setDiscard(false); setDraft(undefined); setBefore(false); setChoosing(false);
    setChange(undefined); setItem(next); setDesktop(originalCrop);
    const existing = !!current?.mobileSrc && next.src === current.src && readable(current.mobileSrc);
    setPhone(existing ? originalCrop : undefined);
    setUseMobileSource(existing);
  }
  function useTarget(entry: PageItem, saved?: Draft) {
    const picked = selection(entry,saved?.scroll);
    setTarget(picked); onSelect(picked);
    setAlt(saved?.alt ?? entry.alt);
    if (saved) {
      setItem(saved.item); setDesktop(saved.desktop); setPhone(saved.phone); setUseMobileSource(!!saved.useMobileSource); setDraft(undefined);
    }
    setChoosing(false);
  }
  async function upload(files: File[], initial = false) {
    if (!files.length || pending || stale || (reading && !initial)) return;
    if (files.length > 12) {setError("Choose up to 12 files at once."); return;}
    const seq = ++active.current;
    setReading(true); setError("");
    try {
      const items: MediaItem[] = [];
      for (const file of files) {
        items.push(await prepareUpload(file));
        if (seq !== active.current) return;
      }
      try {
        const saved = await library(scope,items);
        if (seq !== active.current) return;
        setUploads(saved);
      } catch {
        if (seq !== active.current) return;
        setWarning("Library full or unavailable. New uploads are only in this panel.");
        setUploads(previous => [...items,...previous]);
      }
      setQuery("");
      if (items.length === 1 && target) choose(items[0]);
    } catch (reason) {
      if (seq === active.current) setError(reason instanceof Error && reason.name === "Error" ? reason.message : "Couldn’t open that file. Choose another and retry.");
    } finally { if (seq === active.current) setReading(false); }
  }
  async function removeUpload() {
    if (!remove || locked) return;
    const seq = ++active.current;
    setReading(true);
    try {
      await library(scope,[],remove.src);
      if (active.current === seq) {setUploads(items => items.filter(entry => entry.src !== remove.src));setRemove(undefined);}
    } catch {if (seq === active.current) setError("Couldn’t remove the upload. Try again.");}
    finally {if (seq === active.current) setReading(false);}
  }
  function adjust(next: Partial<Crop>) {
    setError(""); setBefore(false);
    if (mobile && phone) setPhone(previous => ({...(previous ?? desktop), ...next}));
    else setDesktop(previous => ({...previous,...next}));
  }
  function position(node: HTMLElement, x: number, y: number) {
    const box = node.getBoundingClientRect();
    const percent = (value:number) => Math.max(0,Math.min(100,Math.round(value*100)));
    adjust({x:percent((x-box.left)/box.width), y:percent((y-box.top)/box.height)});
  }
  const assets = files.flatMap(entry=>"asset" in entry ? [{name:entry.path,src:entry.asset}] : []);
  const seen = new Set<string>();
  const gallery = [...uploads,...assets,...(references ?? []),...targets].filter(entry=>{
    if (!readable(entry.src) || seen.has(entry.src) || !entry.name.toLowerCase().includes(query.toLowerCase())) return false;
    seen.add(entry.src);
    return true;
  });
  const question = !!item && !target;
  const message = stale ? "The website changed. Cancel and select the image again." : error || notice || warning;

  function dismiss() {
    if (dirty && !discard) setDiscard(true);
    else close();
  }
  const heading = editing ? (clip ? "Edit video" : "Edit image") : question ? "Place media" : target ? (target.tag === "video" ? "Replace video" : "Replace image") : "Media library";
  const canSave = !!change && !locked && !rendering && !before;
  return <div className="media-panel" onKeyDown={event=>{
    if (event.key === "Escape" && !source && !libraryOpen && !event.nativeEvent.isComposing) {
      event.stopPropagation();
      if (remove) setRemove(undefined);
      else if (discard) setDiscard(false);
      else if (choosing && item) setChoosing(false);
      else dismiss();
    }
  }}>
    {source && userId && <ResourcePicker user={userId} tool="Asset library" brief="" source={source}
      saved={()=>setWarning("Saved to your asset library.")} close={()=>setSource(undefined)} useInBuild={()=>""}/>}
    <div className="media-header">
      {(editing || question || choosing) && <button type="button" aria-label={choosing ? "Back to edit" : "Choose another image"} disabled={locked}
        onClick={()=>{if (question) setItem(undefined); else setChoosing(!choosing);setDiscard(false);}}><ArrowLeft size={17}/></button>}
      <h2 ref={title} tabIndex={-1}>{heading}</h2>
      <button type="button" aria-label="Close media" disabled={pending} onClick={dismiss}><X size={18}/></button>
    </div>
    <div className="media-body" ref={scroll} inert={pending}>
      {item && userId && !choosing && item.src.startsWith("data:") &&
        <div className="media-row"><button type="button" disabled={locked} onClick={()=>{
          try {
            const comma=item.src.indexOf(",");
            const type=item.src.slice(5).split(/[;,]/)[0];
            const ext = type==="image/svg+xml"?"svg":type.split("/")[1];
            const payload=item.src.slice(comma+1);
            const bytes=item.src.slice(0,comma).endsWith(";base64")
              ? Uint8Array.from(atob(payload),c=>c.charCodeAt(0)) : decodeURIComponent(payload);
            const name=item.name.split(/[\\/]/).pop()?.replace(/\.[a-z0-9]+$/i,"").slice(0,105) || "Project image";
            setSource(new File([bytes],name+"."+ext,{type}));
          }catch{setError("This artwork cannot be saved as a file.");}
        }}><ImagePlus size={16}/>Save to Asset library</button></div>}
      {editing ? <>
        <div className="media-file">
          {thumbnail(item)}
          <div><strong>{item.name}</strong><span><CircleCheck size={15}/>{clip ? "Short clip" : "Optimized for web"}</span></div>
          {!clip && <div className="media-options" role="group" aria-label="Image fit">
            {(["cover","contain"] as const).map(fit=><button type="button" key={fit} aria-pressed={crop.fit===fit} onClick={()=>adjust({fit})}>{fit==="cover"?"Cover":"Contain"}</button>)}
          </div>}
        </div>
        {!clip && <div className="media-row">
          <div className="media-options" role="group" aria-label="Frame for device">
            <button type="button" aria-pressed={!mobile} onClick={()=>onMobile(false)}>Desktop</button>
            <button type="button" aria-pressed={mobile} onClick={()=>onMobile(true)}>Mobile</button>
          </div>
          {mobile && <label><input type="checkbox" checked={!!phone} onChange={event=>{setBefore(false);setUseMobileSource(false);setPhone(event.target.checked ? {...desktop} : undefined);}}/> Separate crop</label>}
        </div>}
        <div className="media-canvas">
          {clip ? <video src={item.src} controls playsInline/> :
            <button type="button" className="media-focus" ref={focus} aria-label="Crop position" title="Drag or use arrow keys to position the crop"
              onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);position(event.currentTarget,event.clientX,event.clientY);}}
              onPointerMove={event=>{if(event.currentTarget.hasPointerCapture(event.pointerId))position(event.currentTarget,event.clientX,event.clientY);}}
              onKeyDown={event=>{
                const delta = {ArrowLeft:[-5,0],ArrowRight:[5,0],ArrowUp:[0,-5],ArrowDown:[0,5]}[event.key];
                if (delta) {event.preventDefault();adjust({x:Math.max(0,Math.min(100,crop.x+delta[0])),y:Math.max(0,Math.min(100,crop.y+delta[1]))});}
              }}>
              <img src={positionImage} draggable={false} alt="" onLoad={event=>{
                const {naturalWidth,naturalHeight}=event.currentTarget;
                if (naturalHeight) setSourceRatio(naturalWidth/naturalHeight);
              }}/>
              <span className="media-guide" style={{width:width+"%",height:height+"%",left:(100-width)*crop.x/100+"%",top:(100-height)*crop.y/100+"%"}}>
                <i/>
              </span>
            </button>}
        </div>
        {!clip && <>
          <div className="media-row"><span>Ratio</span><div className="media-options" role="group" aria-label="Crop ratio">
            {(["Original","1:1","16:9","4:5"]).map((name,i)=>{
              const aspect=[0,1,16/9,4/5][i];
              return <button type="button" key={name} aria-pressed={crop.aspect===aspect} onClick={()=>adjust({aspect})}>{name}</button>;
            })}
          </div></div>
          <label className="media-zoom">Zoom<input type="range" min={1} max={3} step={.01} value={crop.zoom} onChange={event=>adjust({zoom:Number(event.target.value)})}/><span>{Math.round(crop.zoom*100)}%</span></label>
          <div className="media-row"><small>Drag to position the crop.</small><button type="button" onClick={()=>adjust(originalCrop)}><RotateCcw size={14}/>Reset</button></div>
        </>}
        <label className="media-label">{clip ? "Video description" : "Alt text"}
          <input type="text" value={alt} maxLength={180} placeholder={clip?"Describe the video":"Describe the image for screen readers"} onChange={event=>setAlt(event.target.value)}/>
        </label>
        <div className="media-row">
          {target.path && <div className="media-options" role="group" aria-label="Compare preview">
            <button type="button" aria-pressed={before} onClick={()=>setBefore(true)}>Before</button>
            <button type="button" aria-pressed={!before} onClick={()=>setBefore(false)}>After</button>
          </div>}
          <button type="button" className="media-view" onClick={showPreview}>Preview<ChevronRight size={15}/></button>
        </div>
      </> : question ? <>
        <div className="media-file"><strong>{item.name}</strong></div>
        <button type="button" className="media-insert" disabled={locked} onClick={()=>useTarget({path:"",tag:"img",src:"",name:item.name,alt:""})}><ImagePlus size={16}/> Add at end of page</button>
        {targets.length>0 && <h3>Or replace an image</h3>}
        {targets.map(entry=><button type="button" className="media-target" key={entry.path} disabled={locked} onClick={()=>useTarget(entry)}>
          {thumbnail(entry)}<span>{entry.name}</span><ChevronRight size={15}/></button>)}
      </> : <>
        {draft && !dirty && <div className="media-row">Unsaved edit
          <button type="button" disabled={locked} onClick={()=>{const entry=targets.find(t=>t.path===draft.path);if(entry || !draft.path)useTarget(entry ?? {path:"",tag:"img",src:"",name:draft.item.name,alt:""},draft);}}>Resume</button>
          <button type="button" disabled={locked} onClick={clearDraft}>Discard</button>
        </div>}
        <input hidden ref={input} type="file" multiple accept="image/png,image/jpeg,image/webp,video/mp4,video/webm" aria-label="Choose media files"
          onChange={event=>{void upload(Array.from(event.target.files ?? []));event.target.value="";}}/>
        <button type="button" className="media-drop" data-drag={drag} disabled={locked} onClick={()=>input.current?.click()}
          onDragOver={event=>{event.preventDefault();setDrag(true);}}
          onDragLeave={()=>setDrag(false)}
          onDrop={event=>{event.preventDefault();setDrag(false);if(!locked)void upload(Array.from(event.dataTransfer.files));}}>
          <Upload size={21}/><strong>Upload images or video</strong>
          <small>Or drop JPG, PNG or WebP up to 12 MB<br/>MP4 or WebM up to 180 KB</small>
        </button>
        {file && <div className="media-row">
          {readable(file.src) && !isClip(file.src) && <button type="button" disabled={locked} onClick={()=>choose(file)}>Crop current image</button>}
          {onAsk && !dirty && <button type="button" disabled={locked} onClick={onAsk}><Sparkles size={15}/>{file.tag==="svg" ? "Ask AI to redraw" : "Ask AI"}</button>}
        </div>}
        <label className="media-search"><Search size={15}/><input type="search" aria-label="Search media" value={query} placeholder="Search media" onChange={e=>setQuery(e.target.value)}/></label>
        {userId && <div className="media-row"><button type="button" disabled={locked} onClick={()=>showLibrary(true)}><ImagePlus size={16}/>Asset library</button></div>}
        {libraryOpen && userId && <ResourcePicker user={userId} tool="Asset library" brief="" close={()=>showLibrary(false)}
          useInBuild={()=>""} onMedia={file=>{showLibrary(false);void upload([file]);}}/>}
        <h3>Project media</h3>
        <small>Unused uploads stay in this browser.</small>
        <div className="media-grid">
          {gallery.map((entry,i)=><div key={entry.name+i}>
            <button type="button" disabled={locked || !!remove} onClick={()=>choose(entry)} aria-pressed={entry.src===(item?.src ?? file?.src)} title={entry.name}>
              {thumbnail(entry)}<span>{entry.name}</span>
              {entry.src===(item?.src ?? file?.src) && <Check className="media-check" size={19}/>}
            </button>
            {uploads.includes(entry) && <button type="button" disabled={locked} className="media-delete" aria-label={"Remove upload "+entry.name} onClick={()=>setRemove(entry)}><Trash2 size={14}/></button>}
          </div>)}
        </div>
        {!gallery.length && !reading && <p>{query ? "No matching media." : "Upload an image to get started."}</p>}
      </>}
    </div>
    <div className="media-status" role="status">{reading ? "Loading media…" : message || (rendering ? "Updating preview…" : editing ? (before ? "Showing original in preview" : "Changes won’t go live until you publish.") : "")}</div>
    {remove ? <div className="media-actions"><span>Remove this upload? Saved pages stay intact.</span>
      <button type="button" disabled={locked} onClick={()=>setRemove(undefined)}>Keep</button><button type="button" disabled={locked} onClick={removeUpload}>Remove</button>
    </div> : discard ? <div className="media-actions"><span>Discard your changes?</span>
      <button type="button" onClick={()=>setDiscard(false)}>Keep editing</button><button type="button" onClick={close}>Discard</button>
    </div> : editing && <div className="media-actions">
      <button type="button" disabled={pending} onClick={close}>Cancel</button>
      <button type="button" className="media-save" disabled={!canSave} onClick={async()=>{if (change && canSave && await onApply(change))clearDraft();}}>
        <Check size={15}/>{pending ? "Saving…" : "Save changes"}
      </button>
    </div>}
  </div>;
}
