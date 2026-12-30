"use client";

import { useLayoutEffect } from "react";
import { workspaceTopics } from "../help/workspace-topics";

const targets = {
  support: [...workspaceTopics, "privacy-contact"],
  cookies: ["cookie-preferences"],
  backups: ["project-backups"],
  projects: ["build-projects"],
};

// Settings mounts after session lookup, so native fragment navigation can run too early.
export function useSettingsTarget(kind: keyof typeof targets, ready: boolean, showCookies?: (open: boolean) => void) {
  useLayoutEffect(() => {
    if (!ready) return;
    let frame = 0;
    function reveal() {
      cancelAnimationFrame(frame);
      const id = window.location.hash.slice(1);
      if (!targets[kind].includes(id)) return;
      const target = document.getElementById(id);
      if (!target) return;
      const topic = target.closest("details");
      for (let panel = topic; panel; panel = panel.parentElement?.closest("details") ?? null) panel.open = true;
      showCookies?.(true);
      const control = kind === "projects" ? target : topic?.querySelector("summary") ?? target.querySelector("button");
      frame = requestAnimationFrame(() => {
        if (!target.isConnected || window.location.hash !== "#" + id) return;
        control?.focus({ preventScroll: true });
        (control ?? target).scrollIntoView({ block: kind === "projects" ? "start" : "center", behavior: "instant" });
      });
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    window.addEventListener("popstate", reveal);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", reveal);
      window.removeEventListener("popstate", reveal);
    };
  }, [kind, ready, showCookies]);
}
