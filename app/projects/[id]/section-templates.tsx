import { Fragment, useState } from "react";
import type { FormEvent } from "react";
import { BookOpen, ImageIcon, Link2, Plus, X } from "lucide-react";
import { maxSelectionText } from "../website-selection";
import type { SectionTemplateChange } from "../website-selection";

const templates = [
  { type: "intro", name: "Text and image", description: "An introduction with an optional photo", heading: "About", icon: ImageIcon },
  { type: "publications", name: "Publication grid", description: "Cards for books, articles, or links", heading: "Publications", icon: BookOpen },
  { type: "contact", name: "Contact block", description: "An introduction and a contact link", heading: "Contact", icon: Link2 },
] as const;

type Props = {
  blocked: boolean;
  pending: boolean;
  previewing: boolean;
  notice: string;
  onPreview: (change?: SectionTemplateChange) => void;
  onInsert: (change: SectionTemplateChange) => void;
};

export default function SectionTemplates({ blocked, pending, previewing, notice, onPreview, onInsert }: Props) {
  const [template, setTemplate] = useState<typeof templates[number]>(templates[0]);
  const [position, setPosition] = useState<SectionTemplateChange["position"]>("below");
  const [heading, setHeading] = useState<string>(templates[0].heading);
  const [useTheme, setUseTheme] = useState(true);
  const [entries, setEntries] = useState([0]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || !heading.trim()) return;
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? "").trim();
    const content: SectionTemplateChange["content"] = template.type === "intro" ? { type: "intro", image: value("image"), alt: value("alt") }
      : template.type === "contact" ? { type: "contact", label: value("linkLabel"), href: value("contactAddress") }
      : { type: "publications", entries: entries.map((entry) => ({ title: value(`title-${entry}`), href: value(`href-${entry}`) })).filter(({ title }) => title) };
    const change: SectionTemplateChange = { kind: "add-section", id: `section-${crypto.randomUUID()}`, position, heading: heading.trim(), description: value("description"), useTheme, content };
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLButtonElement && submitter.value === "insert") onInsert(change);
    else onPreview(change);
  }

  function dismissPreview() {
    if (previewing) onPreview();
  }

  return <form className="project-templates-form project-section-templates" onSubmit={submit} onChange={dismissPreview}>
    <h3>Section templates</h3>
    <div className="project-template-cards" role="group" aria-label="Section template">
      {templates.map((choice) => <button key={choice.type} type="button" className="secondary project-template-card" aria-pressed={template === choice} disabled={blocked}
        onClick={() => { if (template !== choice) { dismissPreview(); setTemplate(choice); setHeading(choice.heading); } }}>
        <choice.icon size={19} aria-hidden="true" /><span><strong>{choice.name}</strong><small>{choice.description}</small></span>
      </button>)}
    </div>
    <div className="project-templates-options" role="group" aria-label="Section placement">
      <button type="button" className="secondary" aria-pressed={position === "below"} disabled={blocked} onClick={() => { if (position !== "below") dismissPreview(); setPosition("below"); }}>Below selection</button>
      <button type="button" className="secondary" aria-pressed={position === "above"} disabled={blocked} onClick={() => { if (position !== "above") dismissPreview(); setPosition("above"); }}>Above selection</button>
    </div>
    <label className="project-templates-field">Heading<input name="heading" required maxLength={150} disabled={blocked} value={heading} onChange={(event) => setHeading(event.target.value)} /></label>
    <label className="project-templates-field">Description<textarea name="description" rows={3} maxLength={maxSelectionText} disabled={blocked} /></label>
    {template.type === "intro" && <Fragment key="intro">
      <label className="project-templates-field">Image address (optional)<input name="image" type="url" placeholder="https://" maxLength={2000} disabled={blocked} /></label>
      <label className="project-templates-field">Image description<input name="alt" maxLength={200} disabled={blocked} /></label>
    </Fragment>}
    {template.type === "contact" && <Fragment key="contact">
      <label className="project-templates-field">Contact link text<input name="linkLabel" defaultValue="Get in touch" required maxLength={100} disabled={blocked} /></label>
      <label className="project-templates-field">Contact address<input name="contactAddress" type="url" placeholder="https:// or mailto:" required maxLength={2000} disabled={blocked} /></label>
    </Fragment>}
    {template.type === "publications" && <div className="project-template-publications">
      {entries.map((id, index) => <fieldset key={id} className="project-templates-field" disabled={blocked}>
        <legend>Publication {index + 1}</legend>
        <label className="project-templates-field">Title<input name={`title-${id}`} required maxLength={150} /></label>
        <label className="project-templates-field">Link (optional)<input name={`href-${id}`} type="url" placeholder="https://" maxLength={2000} /></label>
        {entries.length > 1 && <button type="button" className="secondary" onClick={() => { dismissPreview(); setEntries((previous) => previous.filter((entry) => entry !== id)); }}><X size={14} aria-hidden="true" />Remove publication {index + 1}</button>}
      </fieldset>)}
      <button type="button" className="secondary" disabled={blocked || entries.length >= 6} onClick={() => { dismissPreview(); setEntries((previous) => [...previous, (previous.at(-1) ?? 0) + 1]); }}><Plus size={15} aria-hidden="true" />Add publication</button>
    </div>}
    <label className="project-templates-check"><input type="checkbox" checked={useTheme} disabled={blocked} onChange={(event) => setUseTheme(event.target.checked)} />Use project colours and fonts</label>
    {notice && <p className="project-templates-notice" role="status">{notice}</p>}
    <div className="project-templates-actions">
      {previewing ? <button key="exit" type="button" className="secondary" disabled={blocked} onClick={(event) => { event.preventDefault(); dismissPreview(); }}>Exit preview</button>
        : <button key="preview" type="submit" className="secondary" value="preview" disabled={blocked || !heading.trim()}>Preview</button>}
      <button type="submit" className="secondary project-selection-done" value="insert" disabled={blocked || !heading.trim()}><Plus size={16} aria-hidden="true" />{pending ? "Working…" : "Insert section"}</button>
    </div>
  </form>;
}
