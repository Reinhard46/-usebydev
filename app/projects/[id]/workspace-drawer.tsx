"use client";

import { useLayoutEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { X } from "lucide-react";
import { closeAnimatedPanel } from "./project-popover";

export default function WorkspaceDrawer({ anchor, title, subtitle, icon, children, footer, extendToBottom = false, onClose }: {
  anchor: RefObject<HTMLElement | null>;
  title: string;
  subtitle: ReactNode;
  icon: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  extendToBottom?: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    const toolbar = anchor.current;
    if (!element || !toolbar) return;
    const viewport = window.visualViewport;
    const gap = 8;

    function placePanel() {
      const bounds = toolbar.getBoundingClientRect();
      const visibleTop = viewport?.offsetTop ?? 0;
      const visibleLeft = viewport?.offsetLeft ?? 0;
      const visibleWidth = viewport?.width ?? document.documentElement.clientWidth;
      const visibleBottom = visibleTop + (viewport?.height ?? window.innerHeight);
      const width = Math.min(420, bounds.width || visibleWidth, visibleWidth - gap * 2);
      const left = Math.max(visibleLeft + gap, Math.min(bounds.left, visibleLeft + visibleWidth - width - gap));
      const preferredTop = bounds.width ? bounds.bottom + gap : parseFloat(element.style.top) || visibleTop + gap;
      const top = Math.max(visibleTop + gap, Math.min(preferredTop, visibleBottom - 205));
      const availableHeight = visibleBottom - top;

      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
      element.style.width = `${width}px`;
      element.style.height = extendToBottom ? `${availableHeight}px` : "";
      element.style.maxHeight = `${extendToBottom ? availableHeight : Math.min(520, availableHeight - gap)}px`;
    }

    placePanel();
    element.showModal();
    const observer = new ResizeObserver(placePanel);
    observer.observe(toolbar);
    window.addEventListener("resize", placePanel);
    viewport?.addEventListener("resize", placePanel);
    viewport?.addEventListener("scroll", placePanel);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", placePanel);
      viewport?.removeEventListener("resize", placePanel);
      viewport?.removeEventListener("scroll", placePanel);
      element.close();
    };
  }, [anchor, extendToBottom]);

  function close() {
    closeAnimatedPanel(dialog.current, onClose);
  }

  return <dialog ref={dialog} className="workspace-drawer" data-extend-to-bottom={extendToBottom} aria-labelledby="workspace-drawer-title" onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="workspace-drawer-frame">
      <header className="workspace-drawer-header">
        <span className="workspace-drawer-icon" aria-hidden="true">{icon}</span>
        <div className="workspace-drawer-heading"><h2 id="workspace-drawer-title">{title}</h2>{subtitle}</div>
        <button type="button" className="icon-button workspace-drawer-close" aria-label="Close drawer" title="Close drawer" onClick={close}><X size={19} aria-hidden="true" /></button>
      </header>
      <div className="workspace-drawer-body">{children}</div>
      {footer && <footer className="workspace-drawer-footer">{footer}</footer>}
    </div>
  </dialog>;
}
