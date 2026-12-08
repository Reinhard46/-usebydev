"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";

const splitWidthKey = "usebydev.project-split-width";
const dividerWidth = 8;
const minChatWidth = 300;
const minPreviewWidth = 320;

function saveWidth(width: number) {
  try {
    localStorage.setItem(splitWidthKey, String(width));
  } catch {
    // The editor still resizes if browser storage is unavailable.
  }
}

export default function ProjectSplit({ children: [conversation, preview], templatesRef }: { children: [ReactNode, ReactNode]; templatesRef: (element: HTMLDivElement | null) => void }) {
  const editor = useRef<HTMLElement>(null);
  const drag = useRef<{ pointerId: number; offset: number; width: number }>(null);
  const [editorWidth, setEditorWidth] = useState(0);
  const [preferredWidth, setPreferredWidth] = useState(38);
  const [resizing, setResizing] = useState(false);

  useLayoutEffect(() => {
    const element = editor.current;
    if (!element) return;
    try {
      const savedWidth = Number(localStorage.getItem(splitWidthKey));
      if (savedWidth > 0 && savedWidth < 100) setPreferredWidth(savedWidth);
    } catch {
      // Use the initial split when browser storage is unavailable.
    }
    setEditorWidth(element.clientWidth);
    const observer = new ResizeObserver(([entry]) => setEditorWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const paneSpace = Math.max(editorWidth - dividerWidth, minChatWidth + minPreviewWidth);
  const min = editorWidth ? minChatWidth / paneSpace * 100 : 0;
  const max = editorWidth ? 100 - minPreviewWidth / paneSpace * 100 : 100;
  const chatWidth = Math.min(max, Math.max(min, preferredWidth));

  function beginDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, offset: event.clientX - handle.getBoundingClientRect().left, width: chatWidth };
    setResizing(true);
  }

  function dragDivider(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    const bounds = editor.current?.getBoundingClientRect();
    if (!start || start.pointerId !== event.pointerId || !bounds) return;
    const width = (event.clientX - bounds.left - start.offset) / paneSpace * 100;
    start.width = Math.min(max, Math.max(min, width));
    setPreferredWidth(start.width);
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    drag.current = null;
    setResizing(false);
    saveWidth(start.width);
  }

  function resizeWithKeys(event: KeyboardEvent<HTMLDivElement>) {
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = Math.max(min, chatWidth - 2); break;
      case "ArrowRight": next = Math.min(max, chatWidth + 2); break;
      case "Home": next = min; break;
      case "End": next = max; break;
      default: return;
    }
    event.preventDefault();
    setPreferredWidth(next);
    saveWidth(next);
  }

  const style = { "--project-chat-share": chatWidth / 100, "--project-divider-width": `${dividerWidth}px` } as CSSProperties;
  return <main ref={editor} className="project-editor-body" data-resizing={resizing} style={style}>
    {conversation}
    <div className="project-pane-divider" role="separator" aria-orientation="vertical" aria-label="Resize chat and preview" aria-controls="project-conversation-pane"
      aria-valuemin={Math.round(min)} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(chatWidth)} aria-valuetext={`${Math.round(chatWidth)}% chat`}
      tabIndex={0} onPointerDown={beginDrag} onPointerMove={dragDivider} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag} onKeyDown={resizeWithKeys}>
      <span aria-hidden="true">Drag to resize</span>
    </div>
    {preview}
    <div className="project-templates-slot" ref={templatesRef} />
  </main>;
}
