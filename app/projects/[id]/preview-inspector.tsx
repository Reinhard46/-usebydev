import { useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ArrowDownToLine, MessageSquare, MousePointer2, X } from "lucide-react";
import AppSelect from "../../ui/app-select";
import { inlineContainers, maxSelectionText, selectionElementName } from "../website-selection";
import type { PreviewSelection, SectionTemplateChange, SelectionChange } from "../website-selection";
import SectionTemplates from "./section-templates";
import PreviewStyleForm from "./preview-style";

const choices = [
  { kind: "text", label: "Text block" },
  { kind: "service", label: "Service" },
  { kind: "time", label: "Time slot" },
] as const;

export const inspectorPanelId = "project-preview-inspector";
const inspectorTabs = [{ id: "style", label: "Style & fonts" }, { id: "templates", label: "Templates" }, { id: "effects", label: "Effects" }] as const;
export type InspectorTab = typeof inspectorTabs[number]["id"];

type Props = {
  target?: { selection: PreviewSelection; version: number };
  tab: InspectorTab;
  open: boolean;
  blocked: boolean;
  pending: boolean;
  previewing: boolean;
  notice: string;
  onInsert: (change: SelectionChange) => void;
  onPreview: (change?: SectionTemplateChange) => void;
  onClose: () => void;
  onChat: () => void;
  onTab: (tab: InspectorTab) => void;
};

export default function PreviewInspector({ target, tab, open, blocked, pending, previewing, notice, onInsert, onPreview, onClose, onChat, onTab }: Props) {
  const activeButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const title = inspectorTabs.find(({ id }) => id === tab)?.label;
  useLayoutEffect(() => {
    if (open) {
      panel.current?.scrollTo({ top: 0, behavior: "instant" });
      activeButton.current?.focus({ preventScroll: true });
    }
  }, [open, tab]);
  return <section ref={panel} id={inspectorPanelId} className="project-templates-panel" data-open={open} inert={!open} aria-label={title}
    onKeyDown={(event) => { if (event.key === "Escape" && !pending) { event.preventDefault(); onClose(); } }}>
    <header>
      <div className="project-templates-heading" role="group" aria-label="Element editor views">
        <button type="button" className="secondary" disabled={pending} onClick={onChat}><MessageSquare size={15} aria-hidden="true" />Chat</button>
        {inspectorTabs.map(({ id, label }) => <button key={id} ref={id === tab ? activeButton : undefined} type="button" className="secondary"
          disabled={blocked} aria-pressed={id === tab} onClick={() => onTab(id)}>{label}</button>)}
      </div>
      <button type="button" className="icon-button" aria-label={`Close ${title?.toLowerCase()}`} disabled={pending} onClick={onClose}><X size={18} aria-hidden="true" /></button>
    </header>
    {target && <div className="project-template-content" key={target.version}>
      <p className="project-templates-target" title={target.selection.label}><MousePointer2 size={16} aria-hidden="true" /><span><strong>{selectionElementName(target.selection.tag)}</strong><small>{target.selection.label}</small></span></p>
      <div className="project-inspector-view" key={tab}>
      {tab === "style" && <PreviewStyleForm current={target.selection.style} blocked={blocked} pending={pending} notice={notice} onApply={onInsert} onClose={onClose} />}
      {tab === "templates" && <>
        <SectionTemplates blocked={blocked} pending={pending} previewing={previewing} notice={notice} onInsert={onInsert} onPreview={onPreview} />
        <details className="project-template-blocks"><summary>{target.selection.booking ? "Text blocks and booking" : "Text blocks"}</summary>
          <TemplateForm selection={target.selection} blocked={blocked} pending={pending} onInsert={onInsert} onClose={onClose} />
        </details>
      </>}
      {tab === "effects" && <EffectsForm blocked={blocked} notice={notice} onInsert={onInsert} onClose={onClose} />}
      </div>
    </div>}
  </section>;
}

function EffectsForm({ blocked, notice, onInsert, onClose }: Pick<Props, "blocked" | "notice" | "onInsert" | "onClose">) {
  const [shadow, setShadow] = useState<"none" | "soft" | "deep" | "glow">("soft");
  return <form className="project-templates-form project-style-form" onSubmit={(event) => { event.preventDefault(); if (!blocked) onInsert({ kind: "effect", shadow }); }}>
    <label className="project-templates-field">Shadow effect<AppSelect<typeof shadow> label="Shadow effect" value={shadow} disabled={blocked} onChange={setShadow} options={[
      { value: "none", label: "No shadow" }, { value: "soft", label: "Soft shadow" },
      { value: "deep", label: "Deep shadow" }, { value: "glow", label: "Blue glow" },
    ]} /></label>
    {notice && <p className="project-templates-notice" role="status">{notice}</p>}
    <div className="project-templates-actions"><button type="button" className="secondary" disabled={blocked} onClick={onClose}>Cancel</button>
      <button type="submit" className="secondary project-selection-done" disabled={blocked}>Apply effect</button></div>
  </form>;
}

function TemplateForm({ selection, blocked, pending, onInsert, onClose }: Pick<Props, "blocked" | "pending" | "onInsert" | "onClose"> & { selection: PreviewSelection }) {
  const shortInput = useRef<HTMLInputElement>(null);
  const [kind, setKind] = useState<typeof choices[number]["kind"]>("text");
  const [text, setText] = useState("");
  const [description, setDescription] = useState("");
  const [duration, setDuration] = useState("");
  const [block, setBlock] = useState<"p" | "h3" | "blockquote">("p");
  const inline = inlineContainers.has(selection.tag);
  const [inside, setInside] = useState(selection.allowsInside && !selection.jump && !inline);
  const choosePlacement = selection.allowsInside && (block === "p" || !inline);
  const name = kind === "service" ? "Service name" : kind === "time" ? "Appointment time" : "Text to add";

  useLayoutEffect(() => {
    if (kind !== "text") shortInput.current?.focus({ preventScroll: true });
  }, [kind]);

  function insert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = text.trim();
    if (blocked || !value) return;
    if (kind === "service") onInsert({ kind: "add-service", name: value, description: description.trim(), duration: duration.trim() });
    else if (kind === "time") onInsert({ kind: "add-time", time: value });
    else onInsert({ kind: "add", text: value, tag: block, inside: choosePlacement && inside });
  }

  return <form className="project-templates-form" onSubmit={insert}>
    {selection.booking && <div className="project-templates-options" role="group" aria-label="Content to add">
      {choices.map(({ kind: choice, label }) => <button type="button" key={choice} className="secondary" aria-pressed={kind === choice} disabled={blocked}
        onClick={() => { if (kind !== choice) { setKind(choice); setText(""); } }}>{label}</button>)}
    </div>}
    {kind === "text" && <>
      <label className="project-templates-field">Block type
        <AppSelect<typeof block> label="Block type" value={block} disabled={blocked} onChange={setBlock} options={[
          { value: "p", label: "Paragraph" }, { value: "h3", label: "Heading" }, { value: "blockquote", label: "Quote" },
        ]} />
      </label>
      {choosePlacement && <div className="project-templates-field"><span id="project-template-placement">Insert position</span>
        <div className="project-templates-options" role="group" aria-labelledby="project-template-placement">
          <button type="button" className="secondary" disabled={blocked} aria-pressed={inside} onClick={() => setInside(true)}>Inside</button>
          <button type="button" className="secondary" disabled={blocked} aria-pressed={!inside} onClick={() => setInside(false)}>Below</button>
        </div>
      </div>}
    </>}
    <label className="project-templates-field">{name}
      {kind === "text" ? <textarea rows={4} value={text} disabled={blocked} onChange={(event) => setText(event.target.value)} maxLength={maxSelectionText} required />
        : <input ref={shortInput} value={text} disabled={blocked} onChange={(event) => setText(event.target.value)} maxLength={kind === "time" ? 5 : 100} placeholder={kind === "time" ? "16:15" : undefined} required />}
    </label>
    {kind === "service" && <>
      <label className="project-templates-field">Service description<input value={description} disabled={blocked} onChange={(event) => setDescription(event.target.value)} maxLength={200} placeholder="Optional" /></label>
      <label className="project-templates-field">Service duration<input value={duration} disabled={blocked} onChange={(event) => setDuration(event.target.value)} maxLength={40} placeholder="Optional" /></label>
    </>}
    <div className="project-templates-actions">
      <button type="button" className="secondary" disabled={pending} onClick={onClose}>Cancel</button>
      <button type="submit" className="secondary project-selection-done" disabled={blocked || !text.trim()}><ArrowDownToLine size={15} aria-hidden="true" />
        {pending ? "Inserting…" : kind === "service" ? "Add service" : kind === "time" ? "Add time slot" : "Insert block"}
      </button>
    </div>
  </form>;
}
