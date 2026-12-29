import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Folder, LayoutGrid, RotateCcw, Search, ShoppingBag, Star, Store, Trash2, PanelsTopLeft, Utensils, House, Presentation, Coffee } from "lucide-react";
import type { Project } from "./project-data";
import { projectPlatforms } from "./project-data";
import ProjectThumbnail from "./project-thumbnail";
import { useProjectStorage } from "./project-scope";
import "./library.css";

export const shelves = [
  ["My projects", Folder], ["Favorites", Star], ["Templates", LayoutGrid], ["Trash", Trash2]
] as const;
export type Shelf = typeof shelves[number][0];

const starters = [
  ["Online store", ShoppingBag, "Create a responsive online store for a home goods brand. Include product categories, a gallery and a shopping bag preview."],
  ["Portfolio", PanelsTopLeft, "Build a portfolio for a designer with a featured project, case studies and a contact section."],
  ["Booking site", CalendarDays, "Build a booking website for a local studio with services, available times and a preview of the appointment request flow."],
  ["Web app", Store, "Build a web app for managing projects with a dashboard, search and filter controls, and a project detail view."],
  ["Restaurant", Utensils, "Build a mobile-first restaurant site with an illustrated seasonal menu grouped by course, dietary labels, opening hours, directions and clear reservation details. Keep contact information editable and do not invent reviews."],
   ["Property", House, "Build a property showcase with an editorial introduction, accessible property cards, price and amenities, visit information and an enquiry section. Clearly label sample listings."],
   ["Product launch", Presentation, "Build a responsive product landing page with original SVG product artwork, a benefit-led headline, feature comparisons, plans, FAQ and working links to each section. Do not invent endorsements."],
   ["Local services", Coffee, "Build a welcoming local services website with a service catalogue, areas covered, a short work gallery, process, FAQ and a contact section. Include mobile navigation and no fictional customer claims."],
 ] as const;

export function Starters({pick,busy}:{pick:(brief:string)=>void;busy:boolean}) {
  return <div className="ub-starters" id="ub-templates" aria-label="Starter prompts">
    {starters.map(([name,Icon,brief])=><button key={name} className="secondary" type="button"
      disabled={busy} onClick={()=>pick(brief)}><Icon size={16}/>{name}</button>)}
  </div>;
}

export function Library({projects,update,shelf}:{projects:Project[];update:(next:Project[])=>void;shelf:Shelf}) {
  const [query,search]=useState("");
  const [folder,filter]=useState("");
  const [feedback,note]=useState("");
  const store=useProjectStorage();
  const list=projects.filter(p=>shelf==="Trash" ? p.trashed : !p.trashed && (shelf!=="Favorites" || p.favorite));
  const folders=[...new Set(list.map(p=>p.folder).filter((f): f is string=>typeof f==="string" && !!f))];
  const active=folders.includes(folder)?folder:"";
  const shown=list.filter(p=>(!active || p.folder===active) && [p.name,p.folder,p.prompt].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>(b.editedAt??0)-(a.editedAt??0));

  function change(p:Project,patch:Pick<Project,"favorite"|"trashed"|"folder">) {
    try {
      update(store.organize(p.id,patch));
      note(patch.trashed ? "Moved to Trash. You can restore this project." : patch.trashed===false ? "Project restored." : "");
      if ("trashed" in patch || shelf==="Favorites") document.getElementById("ub-search")?.focus({preventScroll:true});
      return true;
    } catch { note("Could not save. Check available browser storage and try again."); return false; }
  }

  return <>
    <div className="ub-library-filter"><label><Search size={15}/>
      <input type="search" value={query} id="ub-search" aria-label="Search projects" placeholder="Search projects…" onChange={e=>search(e.target.value)} />
    </label>
    {folders.map(name=><button type="button" key={name} aria-pressed={active===name} onClick={()=>filter(active===name?"":name)}><Folder size={14}/>{name}</button>)}
    </div>
    <div role="status" className="ub-library-note">{feedback || (!shown.length ? query ? "No matching projects." : shelf==="Trash" ? "Trash is empty." : shelf==="Favorites" ? "Star a project to keep it here." : "Describe an idea above to start your first project." : "")}</div>
    <div className="project-grid ub-library">
      {shown.map(project=><article key={project.id} className="project-card">
        <Link href={"/projects/"+encodeURIComponent(project.id)} aria-label={"Open "+project.name}>
          <ProjectThumbnail project={project}/>
          <span className="project-meta"><strong>{project.name}</strong>
            <span className="kind">{project.trashed?"In Trash":project.publishedSite?"Published version":project.awaitingBuild?"Build pending":"Draft"} · {projectPlatforms(project).map(t=>t.name).join(", ")}</span>
          </span>
        </Link>
        <div className="ub-card-tools">
          {project.trashed ? <button type="button" onClick={()=>change(project,{trashed:false})}><RotateCcw size={15}/>Restore</button> : <>
            <button type="button" aria-pressed={!!project.favorite} aria-label={"Favorite "+project.name} onClick={()=>change(project,{favorite:!project.favorite})}>
              <Star size={16} fill={project.favorite?"currentColor":"none"}/></button>
            <details><summary><Folder size={15}/>{project.folder||"Folder"}</summary>
              <form onSubmit={e=>{e.preventDefault(); const name=String(new FormData(e.currentTarget).get("folder")).trim();
                if (change(project,{folder:name||undefined})) {const wrap=e.currentTarget.closest("details")!;wrap.open=false;wrap.querySelector("summary")?.focus();}}}>
                <input aria-label="Folder name" name="folder" maxLength={60} placeholder="Folder name" defaultValue={project.folder}/>
                <button>Save</button>
              </form></details>
            <button type="button" aria-label={"Move "+project.name+" to Trash"} onClick={()=>change(project,{trashed:true})}><Trash2 size={16}/></button>
          </>}
        </div>
      </article>)}
    </div>
  </>;
}
