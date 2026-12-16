"use client";

import { useLayoutEffect } from "react";

const helpIds = ["start-a-project", "publish-a-website", "restore-a-backup", "preview-on-a-phone", "project-domains"];

// Settings mounts after session lookup, so native fragment navigation can run too early.
export function useSettingsTarget(kind: "support" | "cookies", ready: boolean, showCookies?: (open: boolean) => void) {
  useLayoutEffect(() => {
    if (!ready) return;
    let frame = 0;
    function reveal() {
      cancelAnimationFrame(frame);
      const id = window.location.hash.slice(1);
      if (kind === "cookies" ? id !== "cookie-preferences" : !helpIds.includes(id) && id !== "privacy-contact") return;
      const target = document.getElementById(id);
      if (!target) return;
      const topic = target.closest("details");
      for (let panel = topic; panel; panel = panel.parentElement?.closest("details") ?? null) panel.open = true;
      showCookies?.(true);
      const control = topic?.querySelector("summary") ?? target.querySelector("button");
      frame = requestAnimationFrame(() => {
        if (!target.isConnected || window.location.hash !== "#" + id) return;
        control?.focus({ preventScroll: true });
        (control ?? target).scrollIntoView({ block: "center", behavior: "instant" });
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
