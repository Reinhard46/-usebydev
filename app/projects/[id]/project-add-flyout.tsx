"use client";

import { useLayoutEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { ChevronLeft } from "lucide-react";

export type AddFlyout = "versions" | "github" | "skills" | "connectors" | "knowledge";

export default function ProjectAddFlyout({ kind, label, open, anchor, parentMenu, addButton, onBack, children }: {
  kind: AddFlyout;
  label: string;
  open: boolean;
  anchor: RefObject<HTMLButtonElement | null>;
  parentMenu: RefObject<HTMLDivElement | null>;
  addButton: RefObject<HTMLButtonElement | null>;
  onBack: () => void;
  children: ReactNode;
}) {
  const popover = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = popover.current;
    const row = anchor.current;
    const menu = parentMenu.current;
    const composerTrigger = addButton.current;
    if (!open || !element || !row || !menu || !composerTrigger) return;
    const viewport = window.visualViewport;
    const gap = 8;

    const placeMenu = () => {
      const screenLeft = viewport?.offsetLeft ?? 0;
      const screenTop = viewport?.offsetTop ?? 0;
      const screenRight = screenLeft + (viewport?.width ?? document.documentElement.clientWidth);
      const screenBottom = screenTop + (viewport?.height ?? window.innerHeight);
      const bounds = menu.getBoundingClientRect();
      const width = Math.min(kind === "connectors" ? 248 : 272, screenRight - screenLeft - 2 * gap);
      const right = bounds.right + gap;
      const left = bounds.left - width - gap;
      const side = right + width <= screenRight - gap ? right : left >= screenLeft + gap ? left : undefined;
      const bottom = side === undefined ? Math.min(screenBottom, composerTrigger.getBoundingClientRect().top)
        : kind === "skills" ? Math.min(screenBottom, bounds.bottom + gap) : screenBottom;
      element.dataset.placement = side === undefined ? "stacked" : "side";
      element.style.width = `${width}px`;
      element.style.maxHeight = `${Math.max(65, bottom - screenTop - 2 * gap)}px`;
      element.style.left = `${side ?? Math.max(screenLeft + gap, Math.min(bounds.left, screenRight - width - gap))}px`;
      element.style.top = `${Math.max(screenTop + gap, Math.min(row.getBoundingClientRect().top - 6, bottom - element.offsetHeight - gap))}px`;
    };

    element.showPopover();
    placeMenu();
    element.querySelector<HTMLElement>("a[href], button:not([data-flyout-back])")?.focus({ preventScroll: true });
    const observer = new ResizeObserver(placeMenu);
    observer.observe(menu);
    observer.observe(element);
    menu.addEventListener("scroll", placeMenu, { passive: true });
    window.addEventListener("resize", placeMenu);
    viewport?.addEventListener("resize", placeMenu);
    viewport?.addEventListener("scroll", placeMenu);
    return () => {
      observer.disconnect();
      menu.removeEventListener("scroll", placeMenu);
      window.removeEventListener("resize", placeMenu);
      viewport?.removeEventListener("resize", placeMenu);
      viewport?.removeEventListener("scroll", placeMenu);
      element.hidePopover();
    };
  }, [open, kind, anchor, parentMenu, addButton]);

  return <div ref={popover} popover="manual" id={`project-${kind}-options`} role="group" aria-label={`${label} options`}
    className="project-add-flyout" data-flyout={kind} inert={!open}>
    <button type="button" data-flyout-back className="project-add-back" aria-label="Back to add options" onClick={onBack}>
      <ChevronLeft size={16} aria-hidden="true" /><strong>{label}</strong>
    </button>
    {children}
  </div>;
}
