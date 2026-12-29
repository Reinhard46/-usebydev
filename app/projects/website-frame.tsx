"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { loadWebsiteAssets } from "./website-frame-assets";
import type { WebsiteFile } from "./website-code-data";
import { maxRichTextLength, readPreviewJump, readPreviewSelection } from "./website-selection";
import type { PreviewCaret, PreviewSelection, SelectionEvent, TextControl, TextEditorEvent } from "./website-selection";

import { readReport, verifyLayouts, type PreviewReport, type PreviewRetry, type Verification } from "./preview-layout";
export type { PreviewReport } from "./preview-layout";

type Props = {
  files: WebsiteFile[];
  refreshRevision?: number;
  section?: string;
  sectionRevision?: number;
  mobile?: boolean;
  preventOverscroll?: boolean;
  selecting?: boolean;
  canUndoSelection?: boolean;
  canRedoSelection?: boolean;
  mediaPreview?: import("./website-media-data").MediaChange;
  onMediaDrop?: (item: PreviewSelection, file?: File) => void;
  selectedPath?: string;
  restoreScroll?: number;
  onSelection?: (kind: SelectionEvent, selection?: PreviewSelection) => void;
  onNavigate?: (section: string) => void;
  onVerification?: (state: Verification) => void;
  onPreviewReady?: () => void;
  onPreviewError?: () => void;
  onReport?: (report: PreviewReport) => void;
  editPath?: string;
  editCaret?: PreviewCaret;
  textCommand?: { command: TextControl; id: number };
  onTextEditor?: (event: TextEditorEvent) => void;
};

type FrameDocument = { id: number; files: WebsiteFile[]; revision: number; document: string };

export default function WebsiteFrame({ files, refreshRevision = 0, section, sectionRevision, mobile, preventOverscroll, selecting, canUndoSelection, canRedoSelection, mediaPreview, onMediaDrop, selectedPath, restoreScroll, onSelection, onNavigate, onVerification, onPreviewReady, onPreviewError, onReport, editPath, editCaret, textCommand, onTextEditor }: Props) {
  const [result, setResult] = useState<FrameDocument>();
  const [visible, setVisible] = useState<FrameDocument>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const frameNumber = useRef(0);
  const loading = useRef<{ id: number; ready: () => void } | undefined>(undefined);
  const position = useRef<number | undefined>(undefined);
  const verify = Boolean(onVerification);
  const reportVerification = useEffectEvent((state: Verification) => onVerification?.(state));
  const frames = useRef(new Map<number, HTMLIFrameElement>());
  const selectable = Boolean(onSelection);
  const currentId = visible?.files === files && visible.revision === refreshRevision ? visible.id : undefined;
  const pending = result?.files === files && result.revision === refreshRevision && result !== visible ? result : undefined;
  const reportPreparationError = useEffectEvent(() => {
    onPreviewError?.();
    onTextEditor?.({ kind: "error", message: "The updated preview couldn’t load. Refresh the preview to try again." });
  });

  const reveal = useEffectEvent((prepared: FrameDocument) => {
    if (prepared.files !== files || prepared.revision !== refreshRevision) return;
    setVisible(prepared);
    onPreviewReady?.();
  });

  const receiveMessage = useEffectEvent((event: MessageEvent) => {
    if (!event.data || typeof event.data !== "object") return;
    if (event.data.type === "usebydev-preview-ready" && pending && event.source === frames.current.get(pending.id)?.contentWindow) {
      if (loading.current?.id === pending.id) loading.current.ready();
      return;
    }
    if (!visible || event.source !== frames.current.get(visible.id)?.contentWindow) return;
    if (event.data.type === "usebydev-preview-position" && Number.isFinite(event.data.top)) {
      position.current = Math.max(0, event.data.top);
      return;
    }
    if (currentId === undefined) return;
    const report = readReport(event.data);
    if (report) {
      onReport?.(report);
      return;
    }
    if (event.data.type === "usebydev-preview-navigation" && !selecting) {
      const id = event.data.id === "" ? "" : readPreviewJump(event.data.id);
      if (id !== undefined) onNavigate?.(id);
      return;
    }
    const { kind, value } = event.data;
    if (event.data.type === "usebydev-media-drop" && !editPath) {
      const item = readPreviewSelection(value);
      if (item && ["img", "svg", "video"].includes(item.tag))
        onMediaDrop?.(item, event.data.file instanceof File ? event.data.file : undefined);
      return;
    }
    if (!selecting) return;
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
    if (kind === "exit" || kind === "undo" || kind === "redo") onSelection?.(kind);
    if (kind === "hover" || kind === "pick" || kind === "edit" || kind === "replace" || kind === "crop") {
      const selection = readPreviewSelection(value);
      if (selection || (kind === "hover" && value === null)) onSelection?.(kind, selection);
    }
  });

  useEffect(() => {
    if (currentId === undefined || !selectable) return;
    frames.current.get(currentId)?.contentWindow?.postMessage({ type: "usebydev-request-report" }, "*");
  }, [currentId, selectable]);
  useEffect(() => {
    let disposed = false;
    let controller: AbortController;
    let watchdog: number;
    setError(false);
    function cleanup() {
      window.clearTimeout(watchdog);
      controller.abort();
      loading.current = undefined;
    }
    // Only the project editor verifies generated sites. Retrying here reuses
    // the saved files, never the generation endpoint or another AI request.
    function prepare(retry?: PreviewRetry) {
      controller = new AbortController();
      const { signal } = controller;
      const id = ++frameNumber.current;
      if (verify) reportVerification({ retry });
      function fail(reason: PreviewRetry) {
        if (disposed || signal.aborted) return;
        cleanup();
        setResult(undefined);
        if (verify && !retry) prepare(reason);
        else {
          setError(true);
          reportPreparationError();
        }
      }
      watchdog = window.setTimeout(() => fail("load"), verify ? 10_000 : 20_000);
      async function load() {
        const [{ websiteFrameDocument }, assets] = await Promise.all([
          import("./website-frame-document"),
          loadWebsiteAssets(files, signal),
        ]);
        if (signal.aborted) return;
        const options = { selectable, preventOverscroll };
        const document = websiteFrameDocument(files, assets, options);
        // Load the interactive frame and measure both widths in parallel. Keep the
        // current page visible until this exact attempt has passed both gates.
        const next = { id, files, revision: refreshRevision, document };
        let loaded = false;
        let checked = !verify;
        function commit() {
          if (!loaded || !checked || signal.aborted || loading.current?.id !== id) return;
          cleanup();
          reveal(next);
        }
        loading.current = { id, ready: () => { loaded = true; commit(); } };
        setResult(next);
        if (verify) {
          const source = websiteFrameDocument(files, assets, { ...options, probe: true });
          const checks = await verifyLayouts(source, signal);
          if (signal.aborted) return;
          const { desktop, mobile } = checks;
          if (!retry && (desktop.images || mobile.images)) return fail("image");
          reportVerification({ checks, retry });
          checked = true;
          commit();
        }
      }
      void load().catch(() => fail("load"));
    }
    prepare();
    return () => { disposed = true; cleanup(); };
  }, [files, refreshRevision, attempt, selectable, preventOverscroll, verify]);

  useEffect(() => {
    if (!selectable) return;
    const onMessage = (event: MessageEvent) => receiveMessage(event);
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [selectable]);

  function prepareFrame(prepared: FrameDocument, frame: HTMLIFrameElement) {
    if (prepared !== pending || loading.current?.id !== prepared.id) return;
    const id = section ?? window.location.hash.slice(1);
    const preview = frame.contentWindow;
    if (selectable) preview?.postMessage({ type: "usebydev-prepare-preview", id, top: restoreScroll ?? (verify ? position.current : undefined), selecting, path: selectedPath }, "*");
    else {
      preview?.postMessage({ type: "usebydev-section", id }, "*");
      loading.current.ready();
    }
  }

  useLayoutEffect(() => {
    if (currentId === undefined || !selectable) return;
    frames.current.get(currentId)?.contentWindow?.postMessage({ type: "usebydev-select-mode", enabled: selecting, canUndo: canUndoSelection, canRedo: canRedoSelection, drop: !!onMediaDrop }, "*");
  }, [currentId, selectable, selecting, canUndoSelection, canRedoSelection, !!onMediaDrop]);

  useLayoutEffect(() => {
    if (currentId === undefined || !selecting) return;
    frames.current.get(currentId)?.contentWindow?.postMessage({ type: "usebydev-mark-selection", path: selectedPath }, "*");
  }, [currentId, selectedPath, selecting]);

  useLayoutEffect(() => {
    if (currentId === undefined || !selectable) return;
    frames.current.get(currentId)?.contentWindow?.postMessage({
      type: "usebydev-media-preview", path: selectedPath, change: selecting ? mediaPreview : undefined,
    }, "*");
  }, [currentId, selectable, selectedPath, selecting, mediaPreview]);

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
