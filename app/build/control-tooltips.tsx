"use client";

import { useLayoutEffect, useRef, useState } from "react";

const controls = "button, a[href], summary, [role=button], [data-tooltip]";

export default function ControlTooltips() {
  const tooltip = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<{ control: HTMLElement; label: string }>();

  useLayoutEffect(() => {
    const scope = tooltip.current?.parentElement;
    if (!scope) return;
    let target: HTMLElement;
    let title: string;
    let timeout: number;
    // A button can change action in place, for example when Stop becomes Send.
    const labelObserver = new MutationObserver(dismiss);

    function find(eventTarget: EventTarget) {
      if (!(eventTarget instanceof Element) || eventTarget.closest("[data-tooltip-disabled]")) return;
      return eventTarget.closest<HTMLElement>(controls);
    }

    function dismiss() {
      labelObserver.disconnect();
      window.clearTimeout(timeout);
      if (title && target?.getAttribute("title") === "") target.setAttribute("title", title);
      target = undefined;
      title = undefined;
      setActive(undefined);
    }

    function reveal(control: HTMLElement, delay: number) {
      if (!control || !scope.contains(control) || target === control) return;
      dismiss();
      const accessibleLabel = control.getAttribute("aria-label");
      const iconLabel = accessibleLabel && !control.innerText.trim() ? accessibleLabel : "";
      const label = (control.dataset.tooltip || iconLabel || control.title).trim().replace(/\s+/g, " ");
      if (!label) return;
      target = control;
      title = control.title;
      if (title) control.title = "";
      labelObserver.observe(control, { attributeFilter: ["aria-label", "data-tooltip", "title"] });
      const namedControl = { control, label: label.length > 112 ? `${label.slice(0, 109)}…` : label };
      if (delay) timeout = window.setTimeout(() => setActive(namedControl), delay);
      else setActive(namedControl);
    }

    function hover(event: PointerEvent) {
      if (event.pointerType === "mouse") reveal(find(event.target), 160);
    }

    function leave(event: PointerEvent) {
      if (event.pointerType === "mouse" && find(event.target) === target && find(event.relatedTarget) !== target && !target?.matches(":focus-visible")) dismiss();
    }

    function focus(event: FocusEvent) {
      const control = find(event.target);
      if (control?.matches(":focus-visible")) reveal(control, 0);
    }

    function blur(event: FocusEvent) {
      if (find(event.target) === target) dismiss();
    }

    function keydown(event: KeyboardEvent) {
      if (!target) return;
      if (event.key === "Escape" || (scope.contains(document.activeElement) && (event.key === "Enter" || event.key === " "))) dismiss();
    }

    function scroll() {
      if (document.activeElement !== target || !target?.matches(":focus-visible")) dismiss();
    }

    scope.addEventListener("pointerover", hover);
    scope.addEventListener("pointerout", leave);
    scope.addEventListener("pointerdown", dismiss);
    scope.addEventListener("focusin", focus);
    scope.addEventListener("focusout", blur);
    document.addEventListener("keydown", keydown);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", scroll, true);
    return () => {
      scope.removeEventListener("pointerover", hover);
      scope.removeEventListener("pointerout", leave);
      scope.removeEventListener("pointerdown", dismiss);
      scope.removeEventListener("focusin", focus);
      scope.removeEventListener("focusout", blur);
      document.removeEventListener("keydown", keydown);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", scroll, true);
      labelObserver.disconnect();
      window.clearTimeout(timeout);
      if (title && target?.getAttribute("title") === "") target.setAttribute("title", title);
    };
  }, []);

  useLayoutEffect(() => {
    const element = tooltip.current;
    if (!element || !active?.control.isConnected) return;
    element.showPopover?.();
    // Stay close to the icons without covering a second row of tools.
    const toolbar = active.control.closest(".composer-menu-panel, .platform-options")
      ? null : active.control.closest(".build-composer .composer-footer");

    function place() {
      const width = element.offsetWidth;
      const height = element.offsetHeight;
      const anchor = active.control.getBoundingClientRect();
      const dialog = active.control.closest("dialog")?.getBoundingClientRect();
      const gap = 7;
      const maxLeft = document.documentElement.clientWidth - width - gap;
      const left = Math.max(gap, Math.min(anchor.left + (anchor.width - width) / 2, maxLeft));
      const above = anchor.top - height - gap;
      const below = toolbar ? toolbar.getBoundingClientRect().bottom + 4 : anchor.bottom + gap;
      const fitsBelow = below + height <= window.innerHeight;
      const useBelow = !!toolbar || above < gap || (active.control.dataset.tooltipPlacement === "bottom" && fitsBelow);
      const hidden = anchor.bottom <= (dialog?.top ?? 0) || anchor.top >= (dialog?.bottom ?? window.innerHeight)
        || (toolbar && (!fitsBelow || !!toolbar.querySelector(".composer-menu[open]")));

      element.style.left = `${left}px`;
      element.style.top = `${useBelow ? below : above}px`;
      element.style.visibility = hidden ? "hidden" : "";
    }

    place();
    let observer: ResizeObserver | undefined;
    const composer = toolbar?.closest(".build-composer");
    if (composer) {
      observer = new ResizeObserver(place);
      observer.observe(composer);
    }
    window.addEventListener("scroll", place, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", place, true);
      element.hidePopover?.();
    };
  }, [active]);

  return <div ref={tooltip} className="workspace-control-tooltip" data-placement={active?.control.dataset.tooltipPlacement} popover="manual" aria-hidden="true" hidden={!active}>{active?.label}</div>;
}
