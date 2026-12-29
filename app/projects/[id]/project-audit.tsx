"use client";

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { Bug, Database, Monitor, ShieldCheck } from "lucide-react";
import type { WorkspaceProject } from "../../build/project-data";
import { workspaceSteps } from "../../build/project-data";
import WorkspaceDrawer from "./workspace-drawer";

const auditLabel = "Audit & checks — platform, UI and database";
export const auditOptions = [
  { id: "full", label: "Full platform audit", description: "Preview, build progress and integration status", icon: ShieldCheck },
  { id: "ui", label: "Check platform UI errors", description: "Headings, controls, images and layout", icon: Monitor },
  { id: "database-ui", label: "Check database UI errors", description: "Database interface and connection status", icon: Database },
  { id: "database-server", label: "Check database server", description: "Database service availability", icon: Bug },
] as const;

export type AuditKind = typeof auditOptions[number]["id"];
type Check = { title: string; detail: string; state: "Passed" | "Review" | "Unavailable" };
export type AuditResults = { title: string; checks: Check[]; acceptance: string[] };

export function AuditMenu({ onRun, attention }: { onRun: (kind: AuditKind) => void; attention: boolean }) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div ref={container} className="workspace-audit">
    <button ref={trigger} type="button" className="icon-button project-tool-button workspace-audit-trigger" aria-expanded={open} aria-controls="workspace-audit-options" aria-label={attention ? "Checks · Preview needs attention" : auditLabel} onClick={() => setOpen(!open)}>
        <ShieldCheck size={16} aria-hidden="true" /><span className="editor-tool-label">Checks</span>
        {attention && <span className="editor-alert" aria-hidden="true" />}
      </button>
    <div id="workspace-audit-options" className="workspace-audit-options" role="group" aria-label="Audit options" data-open={open} inert={!open} onBlur={(event) => { if (event.relatedTarget && !container.current?.contains(event.relatedTarget)) setOpen(false); }}>
      {auditOptions.map(({ id, label, description, icon: Icon }) => <button type="button" key={id} onClick={() => { setOpen(false); trigger.current?.focus(); onRun(id); }}>
        <span className="workspace-audit-icon" data-kind={id}><Icon size={18} aria-hidden="true" /></span>
        <span><strong>{label}</strong><small>{description}</small></span>
      </button>)}
    </div>
  </div>;
}

export function inspectProject(kind: AuditKind, project: WorkspaceProject, viewport: HTMLElement | null, storageWarning: string): AuditResults {
  const checks: Check[] = [];
  const { plan, completedSteps = [] } = project.workspace;
  const acceptance = plan.sections.find(({ title }) => title === "Acceptance checks")?.items ?? [];
  if (kind === "full") {
    const steps = workspaceSteps(project.workspace);
    const remaining = steps.filter((step) => !completedSteps.includes(step)).length;
    checks.push({ title: "Browser storage", state: storageWarning ? "Review" : "Passed", detail: storageWarning || "The project is saved in this browser." });
    checks.push({ title: "Build checklist", state: remaining ? "Review" : "Passed", detail: `${steps.length - remaining} of ${steps.length} documented steps checked off.` });
  }
  if (kind === "full" || kind === "ui") {
    const preview = viewport?.querySelector(".project-demo-site");
    if (!preview) checks.push({ title: "Website preview", state: "Unavailable", detail: "Open a website preview to run UI checks." });
    else {
      const heading = preview.querySelector("h1, h2");
      const labels = Array.from(preview.querySelectorAll("button, a")).every((control) => Boolean(control.getAttribute("aria-label")?.trim() || control.textContent?.trim()));
      const hasHeading = Boolean(heading?.textContent?.trim());
      checks.push({ title: "Heading and control names", state: hasHeading && labels ? "Passed" : "Review", detail: hasHeading && labels ? "The preview has a heading and its links and buttons have names." : "A heading or control name needs review." });
      const images = Array.from(preview.querySelectorAll("img"));
      const broken = images.filter((image) => !image.hasAttribute("alt") || (image.complete && image.naturalWidth === 0));
      const loading = images.some((image) => !image.complete);
      checks.push({ title: "Preview images", state: broken.length ? "Review" : loading || images.length === 0 ? "Unavailable" : "Passed", detail: broken.length ? `${broken.length} image(s) failed to load or need alt text.` : loading ? "Wait for the images to load, then run the audit again." : images.length ? `${images.length} loaded image(s) have alt attributes.` : "The preview has no image elements to check." });
      const width = viewport?.clientWidth ?? 0;
      const overflow = Boolean(width && viewport!.scrollWidth > width + 1);
      checks.push({ title: "Horizontal overflow", state: width ? overflow ? "Review" : "Passed" : "Unavailable", detail: width ? overflow ? `The preview scrolls sideways at ${width}px.` : `The preview fits at ${width}px.` : "Open the Preview pane to measure its layout." });
    }
  }
  if (kind === "full" || kind === "database-ui") checks.push({ title: "Database UI", state: "Unavailable", detail: "This workspace has no connected database interface to inspect." });
  if (kind === "full" || kind === "database-server") checks.push({ title: "Database server", state: "Unavailable", detail: "Published previews use server files. Database queries and migrations require a database connection." });
  return { title: auditOptions.find(({ id }) => id === kind)!.label, checks, acceptance: kind === "full" ? acceptance : [] };
}

export function AuditReport({ anchor, name, results, onChecklist, onClose }: { anchor: RefObject<HTMLElement | null>; name: string; results: AuditResults; onChecklist: () => void; onClose: () => void }) {
  return <WorkspaceDrawer anchor={anchor} title={results.title} subtitle={<p>{name}</p>} icon={<ShieldCheck size={20} />} onClose={onClose}>
    <ul className="workspace-drawer-list" aria-label="Audit results">{results.checks.map(({ title, detail, state }) => <li key={title} className="workspace-drawer-item">
      <div className="workspace-audit-result"><h3>{title}</h3><span data-state={state}>{state}</span></div><p>{detail}</p>
    </li>)}</ul>
    {results.acceptance.length > 0 && <details className="workspace-audit-acceptance"><summary>Acceptance checks from your plan</summary><ul>{results.acceptance.map((item) => <li key={item}>{item}</li>)}</ul></details>}
    {results.checks.some(({ title }) => title === "Build checklist") && <button type="button" className="secondary workspace-drawer-primary" onClick={onChecklist}>Open build checklist</button>}
  </WorkspaceDrawer>;
}
