"use client";
import {useEffect, useState} from "react";
import {CheckCircle2, CircleAlert, GitBranch, Globe2} from "lucide-react";
import type {Project} from "../../build/project-data";
import ProjectThumbnail from "../../build/project-thumbnail";

type Check = [string,boolean];
export function PublishReview({project}:{project:Project}){
  const files=project.websiteCode;
  const [report,setReport]=useState<Check[]>([]);
  useEffect(()=>{
    const page=files?.find(file=>file.path==="index.html");
    if(!page||!("text" in page))return;
    const content=document.createElement("template");
    content.innerHTML=page.text;
    const doc=content.content;
    const missing=[...doc.querySelectorAll("img")].filter(img=>!img.hasAttribute("alt"));
    const bad=[...doc.querySelectorAll("a")].filter(a=>{
      const link=a.getAttribute("href")?.trim();
      return !link || (link.startsWith("#")&&!doc.getElementById(link.slice(1)));
    });
    const viewport=doc.querySelector('meta[name="viewport"]')?.getAttribute("content")?.includes("device-width");
    const title=doc.querySelector("title")?.textContent?.trim();
    const checks:Check[]=[
      [title?"Page title present":"Add a page title",!!title],
      [viewport?"Mobile viewport set":"Check mobile layout",!!viewport],
      [bad.length?bad.length+" empty or broken section links":"Section links checked",!bad.length],
      [missing.length?missing.length+" images missing alt attributes":"Image alt attributes checked",!missing.length]
    ];
    setReport(checks);
  },[files]);
  return <div className="ub-review">
    <ProjectThumbnail project={project}/>
    <div><strong>{project.name}</strong><p><Globe2 size={14}/>Anyone with the published link can view this version.</p></div>
    <section><strong>Before publishing</strong>
    {report.map(([label,ok])=><div key={label} data-ok={ok}>{ok?<CheckCircle2 size={15}/>:<CircleAlert size={15}/>}{label}</div>)}
    {!report.length&&<p>Check the desktop and mobile previews before sharing.</p>}
    <div><GitBranch size={15}/>{project.repository?"Repository linked. Push changes separately.":"GitHub is optional"}</div>
    </section>
    <small>These checks cover the home page markup. Test forms, checkout and external links separately.</small>
  </div>;
}