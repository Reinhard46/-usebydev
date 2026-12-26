"use client";
import { useMemo } from "react";
import type { PreviewReport } from "../website-frame";
import { PreviewChecks } from "./edit-review";
import {CheckCircle2, CircleAlert, GitBranch, Globe2} from "lucide-react";
import type {Project} from "../../build/project-data";
import ProjectThumbnail from "../../build/project-thumbnail";

type Check = [string,boolean];
export function PublishReview({ project, previewReport, previewLoadFailed }: {
  project: Project; previewReport?: PreviewReport; previewLoadFailed?: boolean;
}) {
  const files=project.websiteCode;
  const report = useMemo<Check[]>(() => {
    const page=files?.find(file=>file.path==="index.html");
    if (!page || !("text" in page) || typeof document === "undefined") return [];
    const content=document.createElement("template");
    content.innerHTML=page.text;
    const doc=content.content;
    const missing=[...doc.querySelectorAll("img")].filter(img=>!img.hasAttribute("alt"));
    const bad=[...doc.querySelectorAll("a")].filter(a=>{
      const link=a.getAttribute("href")?.trim();
      if (!link) return true;
      if (!link.startsWith("#")) return false;
      try { return !doc.getElementById(decodeURIComponent(link.slice(1))); } catch { return true; }
    });
    const viewport=doc.querySelector('meta[name="viewport"]')?.getAttribute("content")?.includes("device-width");
    const title=doc.querySelector("title")?.textContent?.trim();
    const checks:Check[]=[
      [title?"Page title present":"Add a page title",!!title],
      [viewport?"Mobile viewport set":"Check mobile layout",!!viewport],
      [bad.length?bad.length+" empty or broken section links":"Section links checked",!bad.length],
      [missing.length?missing.length+" images missing alt attributes":"Image alt attributes checked",!missing.length]
    ];
    return checks;
  }, [files]);
  return <div className="ub-review">
    <ProjectThumbnail project={project}/>
    <div><strong>{project.name}</strong><p><Globe2 size={14}/>Anyone with the published link can view this version.</p></div>
    <section><strong>Before publishing</strong>
    {report.map(([label,ok])=><div key={label} data-ok={ok}>{ok?<CheckCircle2 size={15}/>:<CircleAlert size={15}/>}{label}</div>)}
    {!report.length&&<p>Check the desktop and mobile previews before sharing.</p>}
      {files && <PreviewChecks report={previewReport} failed={previewLoadFailed} />}
    <div><GitBranch size={15}/>{project.repository?"Repository linked. Push changes separately.":"GitHub is optional"}</div>
    </section>
    <small>These checks cover the home page markup. Test forms, checkout and external links separately.</small>
  </div>;
}