"use client";

import { useLayoutEffect, useRef } from "react";
import type { MouseEvent, ReactNode } from "react";
import { legalDocumentFromSlug, legalDocumentTitles } from "../settings/legal-data";
import type { LegalDocumentId, LegalReaderData } from "../settings/legal-data";
import DocumentView from "./document-view";
import ReaderShell from "./reader-shell";

type Props = {
  data: LegalReaderData;
  workspace: boolean;
  close: () => void;
  read: (id: LegalDocumentId) => void;
  feedback: ReactNode;
};

export default function ReaderDialog({ data, close, read, feedback, workspace }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.scrollTop = 0;
    const title = panel.querySelector<HTMLElement>("#legal-document-title");
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  }, [data]);

  function navigate(event: MouseEvent<HTMLDialogElement>) {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const link = (event.target as Element).closest("a");
    if (!link || link.origin !== location.origin) return;
    const href = link.getAttribute("href") ?? "";
    if (href.startsWith("#")) {
      // Keep headings inside the reader without adding entries to the workspace history.
      const target = document.getElementById(href.slice(1));
      if (target && dialog.current?.contains(target)) {
        event.preventDefault();
        target.tabIndex = -1;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start", behavior: "instant" });
      }
      return;
    }
    const id = href.startsWith("/legal/") && legalDocumentFromSlug(href.slice(7));
    if (!id && (!workspace || href !== location.pathname)) return;
    event.preventDefault();
    link.closest<HTMLDialogElement>(".legal-search-dialog")?.close();
    if (id) read(id);
    else close();
  }

  return <dialog ref={dialog} className="legal-reader-dialog" aria-label={legalDocumentTitles[data.id]}
    onClickCapture={navigate} onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}>
    <ReaderShell close={close} workspace={workspace}>
      <DocumentView key={data.id} {...data} workspace={workspace} />
    </ReaderShell>
    {feedback}
  </dialog>;
}
