"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { loadWebsiteAssets } from "./website-frame-assets";
import type { WebsiteFile } from "./website-code-data";
import { maxRichTextLength, readPreviewJump, readPreviewSelection } from "./website-selection";
import type { PreviewCaret, PreviewSelection, SelectionEvent, TextControl, TextEditorEvent } from "./website-selection";

export type PreviewReport = { images: number; pending: number; links: number; buttons: number; overflow: number };
type Props = {
  files: WebsiteFile[];
  refreshRevision?: number;
  section?: string;
  sectionRevision?: number;
  mobile?: boolean;
  preventOverscroll?: boolean;
  selecting?: boolean;
  canUndoSelection?: boolean;
  selectedPath?: string;
  restoreScroll?: number;
  onSelection?: (kind: SelectionEvent, selection?: PreviewSelection) => void;
  onNavigate?: (section: string) => void;
  onPreviewReady?: () => void;
  onPreviewError?: () => void;
  onReport?: (report: PreviewReport) => void;
  editPath?: string;
  editCaret?: PreviewCaret;
  textCommand?: { command: TextControl; id: number };
  onTextEditor?: (event: TextEditorEvent) => void;
};

type FrameDocument = { id: number; files: WebsiteFile[]; revision: number; document: string };

export default function WebsiteFrame({ files, refreshRevision = 0, section, sectionRevision, mobile, preventOverscroll, selecting, canUndoSelection, selectedPath, restoreScroll, onSelection, onNavigate, onPreviewReady, onPreviewError, onReport, editPath, editCaret, textCommand, onTextEditor }: Props) {
  const [result, setResult] = useState<FrameDocument>();
  const [visible, setVisible] = useState<FrameDocument>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const frameNumber = useRef(0);
  const watchdog = useRef<number | undefined>(undefined);
  const frames = useRef(new Map<number, HTMLIFrameElement>());
  const selectable = Boolean(onSelection);
  const currentId = visible?.files === files && visible.revision === refreshRevision ? visible.id : undefined;
  const pending = result?.files === files && result.revision === refreshRevision && result !== visible ? result : undefined;
  const reportPreparationError = useEffectEvent(() => {
    onPreviewError?.();
    onTextEditor?.({ kind: "error", message: "The updated preview couldn’t load. Refresh the preview to try again." });
  });

  function showDocument(prepared: FrameDocument) {
    window.clearTimeout(watchdog.current);
    setVisible(prepared);
    onPreviewReady?.();
  }

  const receiveMessage = useEffectEvent((event: MessageEvent) => {
    if (!event.data || typeof event.data !== "object") return;
    if (event.data.type === "usebydev-preview-ready" && pending && event.source === frames.current.get(pending.id)?.contentWindow) {
      showDocument(pending);
      return;
    }
    if (currentId === undefined || event.source !== frames.current.get(currentId)?.contentWindow) return;
    if (event.data.type === "usebydev-preview-report") {
      const { images, pending, links, buttons, overflow } = event.data;
      if ([images, pending, links, buttons, overflow].every(n => Number.isSafeInteger(n) && n >= 0))
        onReport?.({ images, pending, links, buttons, overflow });
      return;
    }
    if (event.data.type === "usebydev-preview-navigation" && !selecting) {
      const id = event.data.id === "" ? "" : readPreviewJump(event.data.id);
      if (id !== undefined) onNavigate?.(id);
      return;
    }
    if (!selecting) return;
    const { kind, value } = event.data;
    if (event.data?.type === "usebydev-text-editor" && editPath && value && typeof value === "object") {
      if (value.kind === "ready") onTextEditor?.({ kind: "ready" });
      if (value.kind === "cancel") onTextEditor?.({ kind: "cancel" });
      if (value.kind === "error" && typeof value.message === "string") onTextEditor?.({ kind: value.kind, message: value.message.slice(0, 160) });
      if (value.kind === "done" && typeof value.markup === "string" && value.markup.length <= maxRichTextLength) {
        const next = readPreviewSelection(value.next?.item);
        onTextEditor?.({
          kind: "done", markup: value.markup, changed: value.changed === true, href: typeof value.href === "string" ? value.href : undefined,
          label: typeof value.label === "string" ? value.label.slice(0, 150) : undefined,
          next: next ? { item: next, edit: value.next.edit === true } : undefined,
          jump: readPreviewJump(value.jump),
        });
      }
      return;
    }
    if (event.data?.type !== "usebydev-selection") return;
    if (kind === "exit" || kind === "undo") onSelection?.(kind);
    if (kind === "hover" || kind === "pick" || kind === "edit") {
      const selection = readPreviewSelection(value);
      if (selection || (kind === "hover" && value === null)) onSelection?.(kind, selection);
    }
  });

  useEffect(() => {
    if (currentId === undefined || !selectable) return;
    frames.current.get(currentId)?.contentWindow?.postMessage({ type: "usebydev-request-report" }, "*");
  }, [currentId, selectable]);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    // Recover if assets stall or the replacement frame never acknowledges setup.
    watchdog.current = window.setTimeout(() => {
      controller.abort();
      setResult(undefined);
      setError(true);
      reportPreparationError();
    }, 20_000);
    async function prepare() {
      const [{ websiteFrameDocument }, assets] = await Promise.all([
        import("./website-frame-document"),
        loadWebsiteAssets(files, controller.signal),
      ]);
      if (!controller.signal.aborted) {
        const document = websiteFrameDocument(files, assets, { selectable, preventOverscroll });
        setResult({ id: ++frameNumber.current, files, revision: refreshRevision, document });
        setError(false);
      }
    }
    prepare().catch(() => {
      if (controller.signal.aborted) return;
      window.clearTimeout(watchdog.current);
      setError(true);
      reportPreparationError();
    });
    return () => { window.clearTimeout(watchdog.current); controller.abort(); };
  }, [files, refreshRevision, attempt, selectable, preventOverscroll]);

  useEffect(() => {
    if (!selectable) return;
    const onMessage = (event: MessageEvent) => receiveMessage(event);
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [selectable]);

  function prepareFrame(prepared: FrameDocument, frame: HTMLIFrameElement) {
    if (prepared !== pending) return;
    const id = section ?? window.location.hash.slice(1);
    const preview = frame.contentWindow;
    if (selectable) preview?.postMessage({ type: "usebydev-prepare-preview", id, top: restoreScroll, selecting, path: selectedPath }, "*");
    else {
      preview?.postMessage({ type: "usebydev-section", id }, "*");
      showDocument(prepared);
    }
  }

  useLayoutEffect(() => {
    if (currentId === undefined || !selectable) return;
    frames.current.get(currentId)?.contentWindow?.postMessage({ type: "usebydev-select-mode", enabled: selecting, canUndo: canUndoSelection }, "*");
  }, [currentId, selectable, selecting, canUndoSelection]);

  useLayoutEffect(() => {
    if (currentId === undefined || !selecting) return;
    frames.current.get(currentId)?.contentWindow?.postMessage({ type: "usebydev-mark-selection", path: selectedPath }, "*");
  }, [currentId, selectedPath, selecting]);

  useLayoutEffect(() => {
    if (currentId === undefined || !selecting) return;
    const frame = frames.current.get(currentId);
    if (editPath) frame?.focus({ preventScroll: true });
    frame?.contentWindow?.postMessage(editPath
      ? { type: "usebydev-edit-start", path: editPath, caret: editCaret }
      : { type: "usebydev-edit-close" }, "*");
  }, [currentId, selecting, editPath, editCaret]);

  useEffect(() => {
    if (currentId !== undefined && textCommand && (editPath || textCommand.command.kind === "select-parent")) {
      frames.current.get(currentId)?.contentWindow?.postMessage({ type: "usebydev-edit-command", command: textCommand.command }, "*");
    }
  }, [currentId, editPath, textCommand]);

  useEffect(() => {
    const id = section ?? window.location.hash.slice(1);
    for (const frame of frames.current.values()) frame.contentWindow?.postMessage({ type: "usebydev-section", id }, "*");
  }, [section, sectionRevision]);

  return <>
    {[visible, pending].flatMap((entry) => entry ? [entry] : []).map((entry) => {
      const waiting = entry !== visible;
      const inactive = waiting || entry.id !== currentId;
      return <iframe key={entry.id} ref={(node) => {
        if (!node) return;
        frames.current.set(entry.id, node);
        return () => { frames.current.delete(entry.id); };
      }} className="project-website-frame" title={waiting ? "Preparing website preview" : "Website preview"}
        data-mobile={mobile} data-waiting={waiting} data-inactive={inactive} aria-hidden={inactive || undefined} inert={inactive}
        sandbox="allow-scripts" tabIndex={inactive ? -1 : undefined} referrerPolicy="no-referrer" srcDoc={entry.document} onLoad={(event) => prepareFrame(entry, event.currentTarget)} />;
    })}
    {!visible && (error ? onPreviewError ? null : <div className="project-code-empty" role="alert">
      <p>The website preview couldn’t load.</p>
      <button type="button" className="secondary" onClick={() => { setError(false); setAttempt((value) => value + 1); }}>Retry</button>
    </div> : <p className="project-code-empty" role="status">Loading website preview…</p>)}
  </>;
}
