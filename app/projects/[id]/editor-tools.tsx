"use client";

import { useLayoutEffect, useRef } from "react";
import { BrainCircuit, ChevronDown, CodeXml, History, Info, Monitor, Server, Settings, Share2, ShieldCheck, ShoppingBag, UsersRound } from "lucide-react";
import { auditOptions, type AuditKind } from "./project-audit";
import { useProjectPopover } from "./project-popover";
import { GitHubMark } from "../../github/mark";

export type EditorAction = "more" | "source" | "repository" | "storage" | "team" | "share" | "store" | "preview" | "restore" | "knowledge" | "settings";

type Props = {
  anchor: HTMLButtonElement;
  onClose: () => void;
  onAction: (action: EditorAction) => void;
  onAudit: (kind: AuditKind) => void;
  attention: boolean;
  awaitingBuild: boolean;
  published: boolean;
  codeActive: boolean;
};

export function EditorTools({ anchor, onClose, onAction, onAudit, attention, awaitingBuild, published, codeActive }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const workspace = anchor.dataset.menu === "workspace";
  useProjectPopover(dialog, anchor, true, "toolbar", 268);

  useLayoutEffect(() => {
    const panel = dialog.current!;
    const dismiss = (e: Event) => {
      if (e.target instanceof Node && !panel.contains(e.target) && !anchor.contains(e.target)) onClose();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      onClose();
      anchor.focus({ preventScroll: true });
    };
    const observer = new ResizeObserver(() => {
      if (!anchor.offsetWidth) onClose();
    });
    observer.observe(anchor);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [anchor, onClose]);

  function choose(action: () => void) {
    onClose();
    anchor.focus({ preventScroll: true });
    action();
  }

  return <dialog id="editor-actions" ref={dialog} className="editor-actions"
    aria-label={workspace ? "Project tools" : "Project actions"}
    onKeyDown={event => {
      if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button:enabled,summary")).filter(item => item.offsetWidth);
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : current + (event.key === "ArrowDown" ? 1 : -1);
      event.preventDefault();
      items[(next + items.length) % items.length]?.focus();
    }}>
    <h2>{workspace ? "Project tools" : "Project actions"}</h2>
    {workspace ? <>
      <button type="button" onClick={() => choose(() => onAction("restore"))}><History />Version history &amp; backup</button>
      <button type="button" onClick={() => choose(() => onAction("knowledge"))}><BrainCircuit />Project knowledge</button>
      <details>
        <summary><ShieldCheck />Checks{attention && <span className="editor-alert" aria-label="Preview needs attention" />}<ChevronDown /></summary>
        {auditOptions.map(({ id, label, icon: Icon }) =>
          <button key={id} type="button" onClick={() => choose(() => onAudit(id))}><Icon />{label}</button>)}
      </details>
    </> : <>
      <button type="button" onClick={() => choose(() => onAction("more"))}><Info />Project info</button>
      <button type="button" className="editor-compact-action" onClick={() => choose(() => onAction("share"))}><Share2 />Share website</button>
      <button type="button" onClick={() => choose(() => onAction("team"))}><UsersRound />Team members</button>
      <hr />
      {!codeActive && <button type="button" className="editor-compact-action" disabled={awaitingBuild}
        onClick={() => choose(() => onAction("source"))}><CodeXml />Code</button>}
      <button type="button" className="editor-compact-action" onClick={() => choose(() => onAction("repository"))}><GitHubMark size={17} />GitHub</button>
      <button type="button" onClick={() => choose(() => onAction("preview"))}><Monitor />Open website preview</button>
      <button type="button" disabled={awaitingBuild} onClick={() => choose(() => onAction("storage"))}>
        <Server />App hosting<small>{published ? "Published" : "Unpublished"}</small>
      </button>
    </>}
    <button type="button" onClick={() => choose(() => onAction("store"))}><ShoppingBag />Store setup</button>
    {workspace && <>
      <hr />
      <button type="button" onClick={() => choose(() => onAction("settings"))}><Settings />Project settings</button>
    </>}
  </dialog>;
}
