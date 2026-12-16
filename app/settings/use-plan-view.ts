import { useLayoutEffect, useRef, useState } from "react";
import { readPlanView, type PlanView } from "./plan-options";

const storageKey = "usebydev.plans.view";
let fallback: PlanView = { compare: false, credits: false, pricing: false };

function loadView() {
  if (typeof window === "undefined") return fallback;
  const url = new URL(window.location.href);
  const mode = url.pathname === "/settings/plans" ? url.searchParams.get("view") : null;
  let saved = fallback;
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (raw) saved = JSON.parse(raw);
  } catch { /* Tab storage is optional. */ }
  return readPlanView(saved, mode);
}

// Only bridge a synchronous workspace remount. Never retain account data,
// DOM nodes or the old focus target for a later visit.
let resume: { control?: string; top: number } | undefined;

export function usePlanView() {
  const [view, setView] = useState(loadView);
  const account = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const page = account.current?.closest("main");
    if (!page) return;
    const scroller = page.closest("dialog") ?? window;
    const position = resume;
    resume = undefined;
    const readTop = () => "scrollTop" in scroller ? scroller.scrollTop : window.scrollY;
    function rememberPosition() {
      if (window.location.pathname !== "/settings/plans") return;
      try { sessionStorage.setItem(scrollKey, String(readTop())); } catch { /* Optional. */ }
    }
    const scrollKey = storageKey + ".scroll";
    // Chrome has already captured history.state by pagehide. Save just this
    // tab's scroll offset and consume it once, before the reload screen lifts.
    try {
      const top = Number(sessionStorage.getItem(scrollKey));
      sessionStorage.removeItem(scrollKey);
      const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (navigation?.type === "reload" && navigation.name && new URL(navigation.name).pathname === "/settings/plans" &&
          Number.isFinite(top) && top > 0) scroller.scrollTo({ top, behavior: "instant" });
    } catch { /* Browsers can disable tab storage. */ }
    window.addEventListener("pagehide", rememberPosition);
    if (position) {
      const target = position.control && page.querySelector<HTMLElement>(`[data-pc-focus="${position.control}"]`);
      if (target && !target.closest('[aria-hidden="true"]')) target.focus({ preventScroll: true });
      else if (position.control === "retry") page.querySelector<HTMLElement>("#pc-plan")?.focus({ preventScroll: true });
      scroller.scrollTo({ top: position.top, behavior: "instant" });
    }
    return () => {
      window.removeEventListener("pagehide", rememberPosition);
      const focus = document.activeElement;
      const control = focus instanceof HTMLElement && page.contains(focus) ? focus.dataset.pcFocus : undefined;
      const snapshot = { control, top: readTop() };
      resume = snapshot;
      queueMicrotask(() => { if (resume === snapshot) resume = undefined; });
    };
  }, []);

  function update(patch: Partial<PlanView>) {
    const next = { ...view, ...patch };
    setView(next);
    fallback = next;
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* In-memory state still works. */ }
    if (patch.compare === undefined || window.location.pathname !== "/settings/plans") return;
    const url = new URL(window.location.href);
    url.searchParams.set("view", next.compare ? "compare" : "overview");
    window.history.replaceState(window.history.state, "", url);
  }

  return { account, view, update };
}
