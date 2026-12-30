import Image from "next/image";
import { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Search, ShoppingBag } from "lucide-react";
import { starters } from "../build/starters";
import type { HomeDraft } from "./draft";
import styles from "./home.module.css";

export type Begin = (reason: string, choice?: Omit<HomeDraft, "prompt">) => void;

const projects = [
  { id: "goodform", title: "Goodform", type: "Lifestyle ecommerce website",
    brief: "Design Goodform, a warm cream home goods shop with a mint speaker on a peach background, serif headlines, product collections and a shopping bag preview." },
  { id: "brenolo", title: "Brenolo", type: "Glass and steel engineering website",
    brief: "Create Brenolo, a glass and steel engineering website. Pair a full-width blue glass building photograph with a bold white serif headline. Include solutions, projects, expertise and a contact section." },
  { id: "cedar", title: "Cedar Kite Studio", type: "Design portfolio website",
    brief: "Build Cedar Kite Studio, an editorial design portfolio with a cream background, deep red serif type, folded paper artwork, selected work, services and a contact section." },
  { id: "rally", title: "Rally", type: "Tennis booking app",
    brief: "Design Rally, a mobile tennis court booking app with a dark green interface, nearby clubs, a date selector and an interactive booking preview." },
  { id: "forma", title: "Forma", type: "Ceramics store website",
    brief: "Create Forma, a modern ceramics shop in sandy neutrals with an editorial hero and browsable collections of vases, bowls and mugs." },
  { id: "northline", title: "Northline", type: "Cabin rental website",
    brief: "Build a website for Northline with a forest cabin at dusk, white type, a collection of modern cabins, locations and an availability enquiry form." },
] as const;
type Project = typeof projects[number];

function Cover({ id, eager = false }: { id: Project["id"]; eager?: boolean }) {
  const shop = id === "goodform";
  const editorial = id === "cedar";
  const picture = <Image alt="" src={`/showcase/${id}.webp`} unoptimized fill loading={eager ? "eager" : "lazy"} />;
  return <span className={styles.cover} data-cover={id} aria-hidden="true">
    {shop || editorial ? <>
      <span className={styles.coverImage}>{picture}</span>
      <span className={styles.coverHeader}>
        <b>{shop ? "Goodform" : <>Cedar Kite<br />Studio</>}</b>
        {shop ? <>Shop　 Collections　 Journal　 About <Search /><ShoppingBag /></> : "Work　 Services　 Studio　 Contact"}
      </span>
      <span className={styles.coverHeading}>{shop ? <>Objects for<br />a more human<br />home.</> : <>Design<br />with<br />purpose.</>}</span>
      <span className={styles.coverText}>{shop ? <>Thoughtful design for<br />everyday living.</> : <>A creative studio for brands,<br />products, and experiences.</>}</span>
      <span className={styles.coverButton}>{shop ? "Shop the collection" : "View work"} <ArrowRight /></span>
    </> : picture}
  </span>;
}

function ProjectCard({ project, begin, eager }: { project: Project; begin: Begin; eager?: boolean }) {
  const { title, type, brief, id } = project;
  return <button type="button" className={styles.card} aria-haspopup="dialog" aria-label={`Use ${title} — ${type}`}
    onClick={() => begin(`Start with the ${title} project brief in your workspace.`, { starter: brief, target: id === "rally" ? "native" : "web" })}>
    <Cover id={id} eager={eager} />
    <span className={styles.caption}><span>{title} — {type}</span> <ArrowRight /></span>
  </button>;
}

export function Featured({ begin }: { begin: Begin }) {
  const [expanded, setExpanded] = useState(false);
  const [index, setIndex] = useState(1);
  const at = (offset: number) => (index + offset + projects.length) % projects.length;
  return <section className={styles.featured} id="projects" aria-labelledby="featured-title" aria-roledescription={expanded ? undefined : "carousel"}>
    <div className={styles.projectTitle}>
      <h2 id="featured-title">Explore projects</h2>
      <button type="button" aria-controls="project-list" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "Show less" : "View all"} <ArrowRight aria-hidden="true" />
      </button>
    </div>
    {expanded ? <div className={styles.grid} id="project-list">
      {projects.map(project => <ProjectCard key={project.id} project={project} begin={begin} />)}
    </div> : <div className={styles.rail} id="project-list">
      {[-1, 0, 1].map(offset =>
        <ProjectCard key={projects[at(offset)].id} begin={begin} project={projects[at(offset)]} eager />)}
      {([-1, 1] as const).map(direction =>
        <button key={direction} className={styles.arrow} type="button" onClick={() => setIndex(at(direction))}
          aria-label={direction < 0 ? "Previous project" : "Next project"}>
          {direction < 0 ? <ChevronLeft /> : <ChevronRight />}
        </button>)}
      <span aria-live="polite" className="sr-only">{projects[index].title}, {index + 1} of {projects.length}</span>
    </div>}
  </section>;
}

export function Templates({ begin }: { begin: Begin }) {
  return <section className={styles.section} id="templates" aria-labelledby="templates-title">
    <h2 id="templates-title">Starter templates</h2>
    <div className={styles.templateGrid}>
      {starters.map(([name, Icon, brief]) =>
        <button key={name} type="button" aria-haspopup="dialog"
          onClick={() => begin(`Customize the ${name.toLowerCase()} template in your workspace.`, { starter: brief, target: "web" })}>
          <Icon size={24} aria-hidden="true" /><strong>{name}</strong><ArrowRight size={18} aria-hidden="true" />
        </button>)}
    </div>
  </section>;
}
