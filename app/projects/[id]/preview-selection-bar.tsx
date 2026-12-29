"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowDownRight, ArrowDownToLine, ArrowUp, Bold, Check, Copy, Italic, Layers3, Link2, ListChecks, Palette, Plus, Trash2, Type, Underline, WandSparkles, X } from "lucide-react";
import { maxSelectionText, readPreviewJump, safePreviewLink, selectionElementName } from "../website-selection";
import type { PreviewSelection, SectionTemplateChange, SelectionChange, TextControl } from "../website-selection";
import PreviewInspector, { inspectorPanelId } from "./preview-inspector";
import type { InspectorTab } from "./preview-inspector";

type Panel = InspectorTab | "add" | "remove";

type Props = {
  active: boolean;
  selected?: PreviewSelection;
  hovered?: PreviewSelection;
  templatesHost: HTMLDivElement | null;
  onTemplatesOpen: (open: boolean) => void;
  templatePreviewing: boolean;
  onTemplatePreview: (change?: SectionTemplateChange) => void;
  onTemplatesChat: () => void;
  notice: string;
  pending: boolean;
  codeDirty: boolean;
  editing: boolean;
  ready: boolean;
  onChange: (change: SelectionChange) => Promise<boolean>;
  onEdit: () => void; onImage: () => void;
  onSelectParent: () => void;
  onGoToSection: (anchor: string) => void;
  onTextControl: (command: TextControl) => void;
  onCancelText: () => void;
  onCopy: () => void;
  onTodo: () => void;
  onChat?: () => void;
};

function SelectionReveal({ open, children, detail }: { open: boolean; children: ReactNode; detail?: boolean }) {
  return <div className="project-selection-reveal" data-open={open} data-detail={detail} inert={!open} aria-hidden={!open || undefined}>
    <div className="project-selection-reveal-body">{children}</div>
  </div>;
}

export default function PreviewSelectionBar({ active, selected, hovered, templatesHost, onTemplatesOpen, templatePreviewing, onTemplatePreview, onTemplatesChat, notice, pending, codeDirty, editing, ready, onChange, onEdit, onImage, onSelectParent, onGoToSection,
  onTextControl, onCancelText, onCopy, onTodo, onChat }: Props) {
  const addInput = useRef<HTMLInputElement>(null);
  const linkInput = useRef<HTMLInputElement>(null);
  const panelTrigger = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<Panel>();
  const [panelOpen, setPanelOpen] = useState(false);
  const [text, setText] = useState("");
  const [inspector, setInspector] = useState<{ selection: PreviewSelection; version: number; tab: InspectorTab }>();
  const [link, setLink] = useState<string>();
  const [linkError, setLinkError] = useState("");
  const blocked = pending || codeDirty || editing;
  const panelBlocked = pending || codeDirty || (editing && !ready);
  const selectionPath = active ? selected?.path : undefined;
  const [previousPath, setPreviousPath] = useState(selectionPath);
  if (selectionPath !== previousPath) {
    setPreviousPath(selectionPath);
    setPanelOpen(false);
    setLink(undefined);
    setLinkError("");
  }

  const detailsOpen = active && (Boolean(selected) || panel === "add") && panelOpen && !editing;
  const inspectorOpen = Boolean(templatesHost && detailsOpen && inspector && panel === inspector.tab);
  const adding = detailsOpen && panel === "add";
  const linkOpen = active && editing && ready && link !== undefined;
  useLayoutEffect(() => {
    if (adding) addInput.current?.focus({ preventScroll: true });
  }, [adding]);
  useLayoutEffect(() => {
    onTemplatesOpen(inspectorOpen);
  }, [onTemplatesOpen, inspectorOpen]);
  useLayoutEffect(() => {
    if (linkOpen) linkInput.current?.focus({ preventScroll: true });
  }, [linkOpen]);

  async function confirm(change: SelectionChange) {
    if (!panelBlocked && await onChange(change)) setPanelOpen(false);
  }

  function openPanel(next: Panel, trigger: HTMLButtonElement) {
    if (detailsOpen && panel === next) {
      setPanelOpen(false);
      return;
    }
    panelTrigger.current = trigger;
    if (inspectorOpen && next !== "add" && next !== "remove") {
      switchInspectorTab(next);
      return;
    }
    if (next === "add") setText("");
    if (next !== "add" && next !== "remove" && selected) {
      if (templatePreviewing) onTemplatePreview();
      setInspector((target) => ({ selection: selected, version: (target?.version ?? 0) + 1, tab: next }));
    }
    setPanel(next);
    setPanelOpen(true);
    if (editing) onTextControl({ kind: "done" });
  }

  function switchInspectorTab(tab: InspectorTab) {
    if (!inspector || tab === inspector.tab) return;
    if (templatePreviewing) onTemplatePreview();
    setInspector({ ...inspector, tab });
    setPanel(tab);
  }

  function cancelPanel() {
    setPanelOpen(false);
    panelTrigger.current?.focus({ preventScroll: true });
  }

  const target = selected ?? hovered;
  const feedback = linkError || notice || (codeDirty ? "Save or discard your code edits before making visual changes." : "");
  const jump = selected?.jump;
  const buttonLink = selected?.tag === "button" && Boolean(selected.href);
  return <><div className="project-selection-bar">
    <SelectionReveal open={active}><div className="project-selection-row">
      <div className="project-selection-context">
      {selected ? <>
        <div className="project-selection-tools" role="group" aria-label="Edit selected element">
          {["img","svg","video"].includes(selected.tag) && <button type="button" className="secondary ub-photo-action" disabled={panelBlocked} onClick={onImage}>Edit image</button>}
              <span className="project-selection-kind" title={selected.label}>{selectionElementName(selected.tag)}</span>
          <button type="button" className="icon-button" aria-label="Select parent element" disabled={!selected.hasParent || panelBlocked}
            onClick={onSelectParent}><ArrowUp size={15} aria-hidden="true" /></button>
          <button type="button" className="secondary project-selection-edit-tool" aria-label="Text" aria-pressed={editing} disabled={blocked || !selected.editable}
            data-tooltip={selected.editable ? "Edit text in the preview" : "Select a text element to type"}
            onClick={() => { setPanelOpen(false); setLink(undefined); onEdit(); }}><Type size={15} aria-hidden="true" /><span>Text</span></button>
          <button type="button" className="secondary project-selection-edit-tool" aria-label="Style &amp; fonts" aria-expanded={inspectorOpen && panel === "style"} aria-controls={templatesHost ? inspectorPanelId : undefined}
            disabled={panelBlocked || !templatesHost} onClick={(event) => openPanel("style", event.currentTarget)}>
            <Palette size={15} aria-hidden="true" /><span>Style &amp; fonts</span>
          </button>
          <button type="button" className="secondary project-selection-edit-tool" aria-label="Templates" aria-expanded={inspectorOpen && panel === "templates"} aria-controls={templatesHost ? inspectorPanelId : undefined}
            disabled={panelBlocked || !templatesHost} onClick={(event) => openPanel("templates", event.currentTarget)}>
            <Layers3 size={15} aria-hidden="true" /><span>Templates</span>
          </button>
          <button type="button" className="secondary project-selection-edit-tool" aria-label="Effects" aria-expanded={inspectorOpen && panel === "effects"} aria-controls={templatesHost ? inspectorPanelId : undefined}
            disabled={panelBlocked || !templatesHost} onClick={(event) => openPanel("effects", event.currentTarget)}>
            <WandSparkles size={15} aria-hidden="true" /><span>Effects</span>
          </button>
        </div>
        <div className="project-selection-actions" role="group" aria-label="Element actions">
          {onChat && <button type="button" className="secondary project-selection-edit-tool" disabled={panelBlocked}
            aria-label="Add selected element to chat" onClick={onChat}><WandSparkles size={14} aria-hidden /><span>Ask AI</span></button>}
          {jump && !selected.booking && <button type="button" className="secondary project-selection-edit-tool" aria-label="Go to section" disabled={panelBlocked} onClick={() => onGoToSection(jump)}>
            <ArrowDownRight size={14} aria-hidden="true" /><span>Go to section</span>
          </button>}
          <button type="button" className="secondary project-selection-compact" aria-label="Copy" disabled={panelBlocked} onClick={onCopy}>
            {notice === "Element copied." ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}<span>Copy</span>
          </button>
          <button type="button" className="secondary project-selection-compact" aria-label="To-do" disabled={panelBlocked} onClick={onTodo}><ListChecks size={14} aria-hidden="true" /><span>To-do</span></button>
          <button type="button" className="secondary project-selection-compact" aria-label="Duplicate" disabled={panelBlocked} onClick={() => void confirm({ kind: "duplicate" })}><Copy size={14} aria-hidden="true" /><span>Duplicate</span></button>
          <button type="button" className="secondary project-selection-remove" disabled={panelBlocked} aria-expanded={detailsOpen && panel === "remove"} onClick={(event) => openPanel("remove", event.currentTarget)}><Trash2 size={14} aria-hidden="true" />Delete</button>
        </div>
      </> : <p className="project-selection-label" title={target?.label}>
        {hovered ? <><span>{hovered.editable ? "Click to type" : "Click to select"}</span> {hovered.label}</>
          : "Click text to edit it, or click another element to select it."}
      </p>}
      </div>
      {!selected && <div className="project-selection-actions">
        <button type="button" className="secondary" aria-expanded={detailsOpen && panel === "add"} disabled={blocked}
          onClick={(event) => openPanel("add", event.currentTarget)}><Plus size={14} aria-hidden="true" />Add to page</button>
      </div>}
    </div></SelectionReveal>

    <SelectionReveal open={active && editing} detail><div className="project-selection-detail">
      <div className="project-selection-tools" role="group" aria-label="Text formatting">
        <button type="button" className="secondary" aria-label="Bold" disabled={!ready || pending} onMouseDown={(event) => event.preventDefault()} onClick={() => onTextControl({ kind: "format", command: "bold" })}><Bold size={16} aria-hidden="true" /></button>
        <button type="button" className="secondary" aria-label="Italic" disabled={!ready || pending} onMouseDown={(event) => event.preventDefault()} onClick={() => onTextControl({ kind: "format", command: "italic" })}><Italic size={16} aria-hidden="true" /></button>
        <button type="button" className="secondary" aria-label="Underline" disabled={!ready || pending} onMouseDown={(event) => event.preventDefault()} onClick={() => onTextControl({ kind: "format", command: "underline" })}><Underline size={16} aria-hidden="true" /></button>
        <button type="button" className="secondary" aria-label="Add or edit link" aria-expanded={linkOpen} disabled={!ready || pending || (selected?.tag === "button" && !buttonLink)}
          onClick={() => { setLink(link === undefined ? selected?.href ?? "" : undefined); setLinkError(""); }}><Link2 size={16} aria-hidden="true" /></button>
      </div>
      <p className="project-selection-label">Editing {selected ? selectionElementName(selected.tag).toLowerCase() : "text"} · type at the cursor</p>
      <button type="button" className="secondary" disabled={ready && pending} onClick={() => { setLink(undefined); setLinkError(""); onCancelText(); }}><X size={15} aria-hidden="true" />Cancel</button>
      <button type="button" className="secondary project-selection-done" disabled={!ready || pending} onClick={() => onTextControl({ kind: "done" })}><Check size={16} aria-hidden="true" />{ready && pending ? "Saving…" : "Done"}</button>
    </div></SelectionReveal>
    <SelectionReveal open={detailsOpen && (panel === "add" || panel === "remove")} detail><div className="project-selection-detail">
      {panel === "add" && <form className="project-selection-edit" onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) void confirm({ kind: "add", text: text.trim(), tag: "p" });
      }}>
        <input ref={addInput} aria-label="Text to add" value={text} onChange={(event) => setText(event.target.value)} placeholder="Text to add" maxLength={maxSelectionText} required />
        <button type="submit" className="secondary project-selection-done" disabled={blocked || !text.trim()}><ArrowDownToLine size={15} aria-hidden="true" />Insert block</button>
      </form>}
      {panel === "remove" && <>
        <p className="project-selection-label">Delete {selected ? `this ${selectionElementName(selected.tag).toLowerCase()}` : "this element"} from the website?</p>
        <button type="button" className="secondary project-selection-remove" disabled={blocked} onClick={() => void confirm({ kind: "remove" })}>Delete element</button>
      </>}
      <button type="button" className="secondary" disabled={pending} onClick={cancelPanel}>Cancel</button>
    </div></SelectionReveal>
    <SelectionReveal open={linkOpen} detail><form className="project-selection-detail" onSubmit={(event) => {
      event.preventDefault();
      if (link === undefined) return;
      const href = safePreviewLink(link);
      if (!href) { setLinkError("Enter a valid link address."); return; }
      if (buttonLink && (!href.startsWith("#") || !readPreviewJump(href.slice(1)))) {
        setLinkError("Enter a page section such as #services.");
        return;
      }
      onTextControl({ kind: "link", href });
      setLink(undefined);
      setLinkError("");
    }}>
      <input ref={linkInput} aria-label="Link address" value={link ?? ""} onChange={(event) => setLink(event.target.value)} placeholder={buttonLink ? "#services" : "https://…"} required />
      <button type="submit" className="secondary project-selection-done">Apply link</button>
      <button type="button" className="secondary" onClick={() => { setLink(undefined); setLinkError(""); }}>Cancel</button>
    </form></SelectionReveal>
  </div>
    <p className="project-selection-notice" role="status" data-visible={active && !inspectorOpen && Boolean(feedback)}>{active && !inspectorOpen ? feedback : ""}</p>
    {templatesHost && createPortal(<PreviewInspector target={inspector} tab={inspector?.tab ?? "style"} open={inspectorOpen} blocked={blocked} pending={pending} previewing={templatePreviewing} notice={inspectorOpen ? feedback : ""}
      onInsert={(change) => void confirm(change)} onPreview={onTemplatePreview} onClose={cancelPanel} onChat={onTemplatesChat} onTab={switchInspectorTab} />, templatesHost)}
  </>;
}
