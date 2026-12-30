"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { createPortal } from "react-dom";
import { legalDocumentFromSlug, legalDocumentTitles, legalDocumentSlugs, loadLegalData, readLegalReader } from "../settings/legal-data";
import type { LegalDocumentId, LegalReaderData } from "../settings/legal-data";
import "./reader-feedback.css";

type Reader = { data: LegalReaderData; Dialog: typeof import("./reader-dialog").default };
type Request = { id: LegalDocumentId; failed?: boolean };
const hashPrefix = "#read-";

function selectedDocument() {
  return location.hash.startsWith(hashPrefix) ? legalDocumentFromSlug(location.hash.slice(hashPrefix.length)) : undefined;
}

export function useLegalReader(context: "public" | "workspace" = "public") {
  const [reader, setReader] = useState<Reader>();
  const [request, setRequest] = useState<Request>();
  const [feedbackHost, setFeedbackHost] = useState<HTMLElement>();
  const active = useRef<AbortController | null>(null);
  const origin = useRef<HTMLAnchorElement | null>(null);

  const read = useCallback(async (id: LegalDocumentId) => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    const slug = legalDocumentSlugs[id];
    setRequest(undefined);
    const hint = window.setTimeout(() => {
      if (!controller.signal.aborted) setRequest({ id });
    }, 350);
    try {
      // Load the code, stylesheet and selected document before changing the visible surface.
      const [{ default: Dialog }, result] = await Promise.all([
        import("./reader-dialog"),
        loadLegalData("/api/legal?document=" + slug, "Could not open the document.", { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;
      const data = readLegalReader(result, id);
      if (selectedDocument() !== id) {
        const hash = hashPrefix + slug;
        // Keep the settings panel mounted on Back and Forward inside a project.
        const { usebydevWorkspaceSettings, usebydevBuildSettings, legalReader } = history.state ?? {};
        const state = { usebydevWorkspaceSettings, usebydevBuildSettings };
        if (selectedDocument()) history.replaceState({ ...state, legalReader }, "", hash);
        else history.pushState({ ...state, legalReader: true }, "", hash);
      }
      setReader({ data, Dialog });
      setRequest(undefined);
    } catch {
      if (!controller.signal.aborted) setRequest({ id, failed: true });
    } finally {
      window.clearTimeout(hint);
    }
  }, []);

  const hide = useCallback(() => {
    active.current?.abort();
    active.current = null;
    setRequest(undefined);
    setReader(undefined);
    const trigger = origin.current;
    origin.current = null;
    // Wait for the modal to release focus, including when Retry opened it.
    requestAnimationFrame(() => {
      if (!active.current && trigger?.isConnected && document.activeElement === document.body)
        trigger.focus({ preventScroll: true });
    });
  }, []);

  const close = useCallback(() => {
    hide();
    if (selectedDocument()) {
      if (history.state?.legalReader) history.back();
      else history.replaceState(null, "", location.pathname + location.search);
    }
  }, [hide]);

  useEffect(() => {
    function restore() {
      const id = selectedDocument();
      if (id) {
        origin.current ??= document.querySelector<HTMLAnchorElement>(`a[href="/legal/${legalDocumentSlugs[id]}"]`);
        void read(id);
      } else if (active.current) hide();
    }
    if (selectedDocument()) restore();
    window.addEventListener("popstate", restore);
    return () => {
      active.current?.abort();
      window.removeEventListener("popstate", restore);
    };
  }, [read, hide]);

  useEffect(() => {
    if (reader) return;
    function cancel(event: KeyboardEvent) {
      if (event.key !== "Escape" || !active.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (selectedDocument()) close();
      else hide();
    }
    window.addEventListener("keydown", cancel, true);
    return () => window.removeEventListener("keydown", cancel, true);
  }, [reader, hide, close]);

  function onRead(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const id = legalDocumentFromSlug(event.currentTarget.pathname.slice("/legal/".length));
    if (!id) return;
    event.preventDefault();
    origin.current = event.currentTarget;
    setFeedbackHost(event.currentTarget.closest("dialog") ?? document.body);
    void read(id);
  }

  const feedback = request && (request.failed
    ? <div className="legal-reader-feedback" role="alert">
      Couldn’t open {legalDocumentTitles[request.id]}.
      <button type="button" onClick={() => void read(request.id)}>Retry</button>
      <button type="button" onClick={reader ? () => setRequest(undefined) : close}>Dismiss</button>
    </div>
    : <div className="legal-reader-feedback" role="status">Opening {legalDocumentTitles[request.id]}…</div>);

  return { onRead, reader: reader
    ? createPortal(<reader.Dialog data={reader.data} workspace={context === "workspace"} read={read} close={close} feedback={feedback} />, document.body)
    : feedback && createPortal(feedback, feedbackHost ?? document.body) };
}
