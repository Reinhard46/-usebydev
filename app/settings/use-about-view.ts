import { useLayoutEffect, useRef, useState } from "react";
import { readAboutView, type AboutView } from "./about-data";

const viewKey = "usebydev.about.view";
const reloadKey = viewKey + ".scroll";
let fallback = readAboutView(null);

function loadView() {
  if (typeof window === "undefined") return fallback;
  if (window.history.state?.aboutReturn?.view) return readAboutView(window.history.state.aboutReturn.view);
  try {
    const raw = sessionStorage.getItem(viewKey);
    if (raw) return readAboutView(JSON.parse(raw));
  } catch { /* Optional in private browsing. */ }
  return fallback;
}

type Position = { top: number; control?: string };
// Account boundaries can replace the whole workspace. Bridge that single
// commit with public control identifiers only, never an element or form data.
let resume: Position | undefined;

export type Disclosure = { name: keyof AboutView; open: boolean; setOpen: (open: boolean) => void };

export function useAboutView() {
  const main = useRef<HTMLElement>(null);
  const [view, setView] = useState(loadView);

  useLayoutEffect(() => {
    const page = main.current;
    if (!page) return;
    const scroller = page.closest("dialog") ?? window;
    const top = () => "scrollTop" in scroller ? scroller.scrollTop : window.scrollY;
    const remount = resume;
    resume = undefined;
    // A history entry can be revisited repeatedly via Forward and Back.
    let position: Position | undefined = scroller === window ? window.history.state?.aboutReturn : undefined;

    function rememberReload() {
      if (scroller !== window || location.pathname !== "/settings/about") return;
      try { sessionStorage.setItem(reloadKey, String(top())); } catch { /* Optional. */ }
    }
    try {
      const saved = sessionStorage.getItem(reloadKey);
      sessionStorage.removeItem(reloadKey);
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (saved && scroller === window && nav?.type === "reload" && new URL(nav.name).pathname === "/settings/about") {
        position = { top: Number(saved) };
      }
    } catch { /* Tab storage can be unavailable. */ }
    window.addEventListener("pagehide", rememberReload);
    position = remount ?? position;
    if (position && Number.isFinite(position.top) && position.top >= 0) {
      const target = Array.from(page.querySelectorAll<HTMLElement>("[data-about-control]"))
        .find(element => element.dataset.aboutControl === position?.control);
      if (target && !target.closest("[inert]")) target.focus({ preventScroll: true });
      page.dataset.restoredScroll = "true";
      scroller.scrollTo({ top: position.top, behavior: "instant" });
    }
    return () => {
      window.removeEventListener("pagehide", rememberReload);
      const focused = document.activeElement;
      const control = focused instanceof HTMLElement && page.contains(focused) ? focused.dataset.aboutControl : undefined;
      const snapshot = { control: control === "manual" ? "copy" : control, top: top() };
      resume = snapshot;
      queueMicrotask(() => { if (resume === snapshot) resume = undefined; });
    };
  }, []);

  function disclosure(name: keyof AboutView): Disclosure {
    return {
      name, open: view[name],
      setOpen(open: boolean) {
        const next = { ...view, [name]: open };
        setView(next);
        fallback = next;
        if (window.history.state?.aboutReturn) rememberLink(name, next);
        try { sessionStorage.setItem(viewKey, JSON.stringify(next)); } catch { /* In-memory fallback. */ }
      },
    };
  }

  function rememberLink(control: string, snapshot = view) {
    if (location.pathname !== "/settings/about") return;
    const aboutReturn = { control, view: snapshot, top: window.scrollY };
    window.history.replaceState({ ...window.history.state, aboutReturn }, "");
  }

  return { main, disclosure, rememberLink };
}
