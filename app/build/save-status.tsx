"use client";
import {useEffect, useState} from "react";
import {CloudCheck, CloudUpload, CloudOff, HardDrive, TriangleAlert} from "lucide-react";
import {accountHasCopy, option} from "../studio/cloud-backup";

type Props = {storageKey?: string | null; account?:string | null; id:string; warning:boolean; onClick:()=>void};
export function SaveStatus({storageKey:key,account,id,warning,onClick}:Props) {
  const [label, setLabel] = useState("On device");
  useEffect(()=>{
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
     function refresh(event: StorageEvent) {
       if (event.key !== option(key) && event.key !== null) return;
       try { setEnabled(localStorage.getItem(option(key)) === "yes"); setNotice(""); }
       catch { setNotice("Allow browser storage to manage backups."); }
     }
     window.addEventListener("storage", refresh);
     return () => window.removeEventListener("storage", refresh);
   }, [key]);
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
    {notice&&<p role="status">{notice}</p>}</div>;
}