import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Check, PencilLine, ChevronLeft, ChevronRight, Pause, Play, Search, ShoppingBag, X } from "lucide-react";
import { briefLimit, joinBrief } from "../build/brief-text";
import { starters } from "../build/starters";
import type { HomeDraft } from "./draft";
import { placement, useProjectLoop } from "./use-project-loop";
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
  const picture = <Image alt="" src={`/showcase/${id}.webp`} draggable={false} unoptimized fill loading={eager ? "eager" : "lazy"} />;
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

const initial = projects.length - 1;

function ProjectCard({ project, index, preview }: { project: Project; index?: number; preview: () => void }) {
  const { title, type, id } = project;
  return <button type="button" className={styles.card} aria-haspopup="dialog" aria-label={`Preview ${title} — ${type}`}
    data-title={title} style={index === undefined ? undefined : placement(index, initial, projects.length)}
    onClick={preview}>
    <Cover id={id} eager />
    <span className={styles.caption}>
      <span>{title}</span><span className={styles.projectType}>{type}</span><ArrowRight aria-hidden="true" />
    </span>
  </button>;
}

function ProjectPreview({ project, close, begin }: { project: Project; close: () => void; begin: Begin }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { title, type, id, brief } = project;
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  function startProject() {
    close();
    begin(`Start with the ${title} project brief in your workspace.`, { starter: brief, target: id === "rally" ? "native" : "web" });
  }
  return <dialog className={`${styles.panel} ${styles.projectPreview}`} ref={dialog} aria-labelledby="project-title"
    onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => {
      if (event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
    }}>
    <header>
      <div><h2 id="project-title">{title}</h2><span>{type}</span></div>
      <button type="button" aria-label="Close preview" onClick={close}><X size={21} /></button>
    </header>
    <Cover id={id} eager />
    <button type="button" className={styles.primary} aria-haspopup="dialog" onClick={startProject}>
      Use this project <ArrowRight size={19} aria-hidden="true" />
    </button>
  </dialog>;
}

export function Featured({ begin, blocked }: { begin: Begin; blocked: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [preview, setPreview] = useState<Project>();
  const { rail, step, paused, setPaused, announcement } = useProjectLoop(initial, blocked || !!preview, expanded);
  return <section className={styles.featured} id="projects" aria-labelledby="featured-title" aria-roledescription={expanded ? undefined : "carousel"}>
    <div className={styles.projectTitle}>
      <h2 id="featured-title">Explore projects</h2>
      <button type="button" aria-controls="project-list" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "Show less" : "View all"} <ArrowRight aria-hidden="true" />
      </button>
      {!expanded && <button type="button" className={styles.playback} onClick={() => setPaused(!paused)}
        aria-label={paused ? "Play scrolling" : "Pause scrolling"}>
        {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
      </button>}
    </div>
    {expanded ? <div className={styles.grid} id="project-list">
      {projects.map(project => <ProjectCard key={project.id} project={project} preview={() => setPreview(project)} />)}
    </div> : <div className={styles.rail} ref={rail} id="project-list">
      <div className={styles.track} data-track="">
        {projects.map((project, index) => <ProjectCard key={project.id} project={project}
          index={index} preview={() => setPreview(project)} />)}
      </div>
      {([-1, 1] as const).map(direction =>
        <button key={direction} className={styles.arrow} type="button" data-direction={direction} onClick={() => step.current(direction)}
          aria-label={direction < 0 ? "Previous project" : "Next project"}>
          {direction < 0 ? <ChevronLeft /> : <ChevronRight />}
        </button>)}
      <span aria-live="polite" className="sr-only">{announcement}</span>
    </div>}
    {preview && <ProjectPreview project={preview} begin={begin} close={() => setPreview(undefined)} />}
  </section>;
}

type Starter = typeof starters[number][0];

const examples: Record<Starter, Project["id"] | "menu" | "board"> = {
  "Online store": "forma", Portfolio: "cedar", "Booking site": "rally", "Web app": "board",
  Restaurant: "menu", Property: "northline", "Product launch": "goodform", "Local services": "brenolo",
};

export function TemplateArt({ name }: { name: Starter }) {
  const id = examples[name];
  if (id === "menu") return <div className={styles.menuPreview} aria-hidden="true">
    <strong>Oliva</strong><span>Seasonal menu</span>
    <p>Burrata &amp; basil <i>9</i></p><p>Lemon tagliatelle <i>16</i></p><p>Almond cake <i>7</i></p>
  </div>;
  if (id === "board") return <div className={styles.boardPreview} aria-hidden="true">
    <strong>Studio projects</strong>
    <div><span>Website launch</span>In progress</div>
    <div><span>Brand refresh</span>In review</div>
    <div><span>Product photos</span>Done</div>
  </div>;
  return <Cover id={id} />;
}

export function Templates({ prompt, useIdea }: { prompt: string; useIdea: (text: string) => void }) {
  const [index, setIndex] = useState(0);
  const [edits, setEdits] = useState<Partial<Record<Starter, string>>>({});
  const [name, , brief] = starters[index];
  const idea = edits[name] ?? (name === "Online store"
    ? "Build a shop for my handmade ceramics. Include a gallery of vases, bowls and mugs, product pages and a shopping bag."
    : brief);
  const addition = idea.trim();
  const included = prompt.trim() === addition || prompt.endsWith("\n\n" + addition);
  const append = !!prompt.trim() && !included;
  const result = included ? prompt : append ? joinBrief(prompt, addition) : addition;
  const tooLong = result.length > briefLimit;

  return <section className={styles.section} id="templates" aria-labelledby="templates-title">
    <h2 id="templates-title">Start with a template</h2>
    <p className={styles.subtitle}>Pick a starting point and edit the idea.</p>
    <div className={styles.templateGrid}>
      {starters.map(([label, Icon], i) =>
        <button key={label} type="button" aria-pressed={index === i} aria-controls="template-preview" onClick={() => setIndex(i)}>
          <Icon size={22} aria-hidden="true" /><strong>{label}</strong>{index === i && <Check size={18} aria-hidden="true" />}
        </button>)}
    </div>
    <div className={styles.templatePreview} id="template-preview">
      <div className={styles.templateArt}><TemplateArt name={name} /></div>
      <div>
        <label htmlFor="template-idea"><PencilLine size={19} aria-hidden="true" /> Edit your idea<span className="sr-only"> for {name}</span></label>
        <textarea key={name} id="template-idea" rows={3} maxLength={briefLimit} value={idea}
          onChange={event => setEdits({ ...edits, [name]: event.target.value })} />
        <button type="button" className={styles.primary} disabled={!addition || tooLong}
          onClick={() => useIdea(result)}>{append ? "Add to my idea" : "Use this idea"} <ArrowRight aria-hidden="true" /></button>
        {tooLong && <p role="alert">Shorten the combined idea by {result.length - briefLimit} characters. Your existing text is unchanged.</p>}
      </div>
    </div>
  </section>;
}
