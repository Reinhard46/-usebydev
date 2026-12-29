"use client";
import {useEffect, useState} from "react";
import {CloudCheck, CloudUpload, CloudOff, HardDrive, TriangleAlert} from "lucide-react";
import { projectKeyFor } from "./project-storage";
import {accountHasCopy, option} from "../studio/cloud-backup";

type Props = {storageKey?: string | null; account?:string | null; id:string; warning:boolean; onClick:()=>void};
export function SaveStatus({storageKey:key,account,id,warning,onClick}:Props) {
  const [label, setLabel] = useState("On device");
  useEffect(()=>{
    if(!key || !account) { setLabel("On device"); return; }
    let sequence=0;
    function check(event?:Event){
      const detail=(event as CustomEvent | undefined)?.detail;
      if(detail && (detail.account ?? detail)!==account) return;
      const current=++sequence;
      try {
        if(!navigator.onLine) return setLabel("Offline");
        if(!key || !account || localStorage.getItem(option(key))!=="yes") return setLabel("On device");
        if(detail?.text) return setLabel("Backup paused");
        accountHasCopy(key,id).then(saved=>{
          if(sequence===current) setLabel(saved?"Saved":event?.type==="usebydev:backup-complete"?"Backup pending":"Backing up");
        }).catch(()=>{if(sequence===current) setLabel("Check backup");});
      } catch {setLabel("Check storage");}
    }
    check();
    const events=["storage","online","offline","usebydev:backup-status","usebydev:backup-complete","usebydev:backup-request"];
    events.forEach(name=>window.addEventListener(name,check));
    return ()=>{sequence++;events.forEach(name=>window.removeEventListener(name,check));};
  },[key,account,id,warning]);
  const Icon=warning?TriangleAlert:label==="Saved"?CloudCheck:label==="On device"?HardDrive:label==="Backing up"?CloudUpload:CloudOff;
  const text=warning?"Unsaved":label;
  return <button type="button" className="ub-saved" data-warning={warning || label.startsWith("Check") || label==="Backup paused"} data-ok={!warning && label==="Saved"} onClick={onClick}
    aria-label={text+" · Version history and backup"} title={text+" · Version history and backup"}><Icon size={15}/><span>{text}</span></button>;
}

export function BackupChoice({storageKey:key}:{storageKey:string}){
  const [enabled,setEnabled]=useState(()=>{try{return localStorage.getItem(option(key))==="yes";}catch{return false;}});
  const [notice,setNotice]=useState("");
  useEffect(() => {
    function matches(account: unknown) {
      return typeof account === "string" && account.trim() && projectKeyFor(account) === key;
    }
    function refresh(event: StorageEvent) {
      if (event.key !== option(key) && event.key !== null) return;
      try { setEnabled(localStorage.getItem(option(key)) === "yes"); setNotice(""); }
      catch { setNotice("Allow browser storage to manage backups."); }
    }
    function pending() {
      if (enabled) {
        try { if (localStorage.getItem(option(key)) === "yes") setNotice("Checking for changes to back up…"); }
        catch { setNotice("Allow browser storage to manage backups."); }
      }
    }
    function progress(event: Event) {
      const detail = (event as CustomEvent).detail;
      if (enabled && detail?.text && matches(detail.account)) setNotice(detail.text);
    }
    function completed(event: Event) {
      if (enabled && matches((event as CustomEvent).detail)) {
        setNotice("Backup verified. Your latest saved projects and drafts are in your account.");
      }
    }
    window.addEventListener("storage", refresh);
    window.addEventListener("usebydev:backup-request", pending);
    window.addEventListener("usebydev:backup-status", progress);
    window.addEventListener("usebydev:backup-complete", completed);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("usebydev:backup-request", pending);
      window.removeEventListener("usebydev:backup-status", progress);
      window.removeEventListener("usebydev:backup-complete", completed);
    };
  }, [key, enabled]);
  function change(value:boolean){
    try {
      localStorage.setItem(option(key),value?"yes":"no");
      setEnabled(value);
      setNotice(value?"Backup requested. Check the status next to the project title.":"Automatic backup is off. Existing copies are kept.");
      window.dispatchEvent(new Event("usebydev:backup-request"));
    }catch {setNotice("Could not save this setting. Check browser storage.");}
  }
  return <div className="ub-backup"><label><input type="checkbox" checked={enabled} onChange={e=>change(e.target.checked)}/> Automatically back up all projects and drafts to my account</label>
    {enabled&&<button className="secondary" type="button" onClick={()=>change(true)}>Back up now</button>}
    <p role="status" style={{ minHeight: "2.8em" }}>{notice || (enabled
      ? "Up to 20 versions per project. Restore an earlier version as a separate copy."
      : "Projects stay on this device until you enable account backups.")}</p></div>;
}