import { useLayoutEffect } from "react";
import type { RefObject } from "react";

const pendingClose = new WeakMap<HTMLDialogElement, () => void>();

export function closeAnimatedPanel(element: HTMLDialogElement | null, onClose: () => void) {
  if (!element?.open) return;
  pendingClose.set(element, onClose);
  if (element.dataset.closing) return;

  // Continue from the visible position if the panel is dismissed during its entrance.
  const { transform, opacity } = getComputedStyle(element);
  element.style.setProperty("--panel-exit-transform", transform);
  element.style.setProperty("--panel-exit-opacity", opacity);
  element.dataset.closing = "true";

  const animations = element.getAnimations();
  function finish() {
    const afterClose = pendingClose.get(element);
    pendingClose.delete(element);
    if (!element.open) return;
    element.close();
    afterClose?.();
  }

  if (animations.length) void Promise.allSettled(animations.map((animation) => animation.finished)).then(finish);
  else finish();
}

export function useProjectPopover(dialog: RefObject<HTMLDialogElement | null>, anchor?: HTMLButtonElement, attached = false, mode: "modal" | "toolbar" | "composer" = "modal", maxWidth = 405) {
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!attached) {
      element.showModal();
      return () => element.close();
    }

    const header = element.closest(".project-editor")?.querySelector<HTMLElement>(".project-editor-header");
    const composer = mode === "composer" ? anchor?.closest<HTMLElement>(".project-editor-composer") : undefined;
    const toolbar = anchor?.closest<HTMLElement>(".project-workspace-toolbar, .project-pane-switch, .project-editor-header")
      ?? composer?.closest(".project-conversation")?.querySelector<HTMLElement>(".project-workspace-toolbar");
    const viewport = window.visualViewport;
    const gap = 9;

    function placeCard() {
      const visibleToolbar = toolbar?.offsetWidth ? toolbar : header;
      const row = visibleToolbar?.getBoundingClientRect();
      const trigger = anchor?.offsetWidth ? anchor.getBoundingClientRect() : undefined;
      const screenLeft = viewport?.offsetLeft ?? 0;
      const screenTop = viewport?.offsetTop ?? 0;
      const screenRight = screenLeft + (viewport?.width ?? document.documentElement.clientWidth);
      const screenBottom = screenTop + (viewport?.height ?? window.innerHeight);
      const composerBounds = composer?.offsetWidth ? composer.getBoundingClientRect() : undefined;
      if (composerBounds && composerBounds.right > screenLeft + 2 * gap && composerBounds.left < screenRight - 2 * gap) {
        const leftEdge = Math.max(screenLeft + gap, composerBounds.left);
        const rightEdge = Math.min(screenRight - gap, composerBounds.right);
        const width = Math.min(maxWidth, rightEdge - leftEdge);
        const aboveComposer = Math.min(composerBounds.top - gap, screenBottom - gap);
        const belowToolbar = Math.max(screenTop + gap, (row?.bottom ?? screenTop) + gap);
        const top = aboveComposer - belowToolbar >= 190 ? belowToolbar : screenTop + gap;
        const bottom = aboveComposer - top >= 190 ? aboveComposer : screenBottom - gap;
        element.style.width = `${width}px`;
        element.style.left = `${rightEdge - width}px`;
        element.style.top = `${top}px`;
        element.style.bottom = "";
        element.style.maxHeight = `${bottom - top}px`;
        return;
      }
      const toolbarLeft = Math.max(screenLeft, row?.left ?? screenLeft);
      const toolbarRight = Math.min(screenRight, row?.right ?? screenRight);
      const leftEdge = (toolbarRight - toolbarLeft > 2 * gap ? toolbarLeft : screenLeft) + gap;
      const rightEdge = (toolbarRight - toolbarLeft > 2 * gap ? toolbarRight : screenRight) - gap;
      const width = Math.min(maxWidth, rightEdge - leftEdge);
      const left = Math.max(leftEdge, Math.min((trigger?.right ?? leftEdge + width) - width, rightEdge - width));
      const top = Math.max(screenTop + gap, Math.min((row?.bottom ?? screenTop) + gap, screenBottom - 190));
      element.style.width = `${width}px`;
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
      element.style.bottom = "";
      element.style.maxHeight = `${screenBottom - top - gap}px`;
    }

    placeCard();
    let reveal: number | undefined;
    if (mode === "toolbar" && anchor?.dataset.menu === "project" && element.id === "editor-actions") {
      // Let the browser paint the inert preview before placing clickable actions
      // over its iframe. Otherwise a quick Code click can land inside the site.
      reveal = requestAnimationFrame(() => {
        reveal = requestAnimationFrame(() => element.show());
      });
    } else if (mode === "toolbar") element.show();
    else element.showModal();
    const observer = new ResizeObserver(placeCard);
    if (toolbar) observer.observe(toolbar);
    if (composer) observer.observe(composer);
    if (header && header !== toolbar) observer.observe(header);
    if (anchor) observer.observe(anchor);
    window.addEventListener("resize", placeCard);
    viewport?.addEventListener("resize", placeCard);
    viewport?.addEventListener("scroll", placeCard);
    return () => {
      if (reveal !== undefined) cancelAnimationFrame(reveal);
      observer.disconnect();
      window.removeEventListener("resize", placeCard);
      viewport?.removeEventListener("resize", placeCard);
      viewport?.removeEventListener("scroll", placeCard);
      element.close();
    };
  }, [attached, anchor, dialog, mode, maxWidth]);
}
