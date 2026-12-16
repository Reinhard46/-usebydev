import Link from "next/link";
import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import { isSettingsPage } from "./settings-pages";
import type { SettingsPage } from "./settings-pages";

export const SettingsNavigation = createContext<((page: SettingsPage) => void) | null>(null);

// Keep internal links in the current workspace. Leave project links, ticket
// fragments and modified clicks to Next and the browser.
export function SettingsLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const open = useContext(SettingsNavigation);
  const target = href.startsWith("/settings/") ? href.slice("/settings/".length) : undefined;
  return <Link href={href} className={className} onNavigate={(event) => {
    if (open && isSettingsPage(target)) {
      event.preventDefault();
      open(target);
    }
  }}>{children}</Link>;
}

export function useSettingsNavigation(page: SettingsPage | undefined) {
  const workspace = useRef<HTMLDivElement>(null);
  const previous = useRef(page);
  const ready = useRef<(() => void) | null>(null);
  const active = useRef<ViewTransition | null>(null);

  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = page;
    if (from === page) return;

    // Reset the scroll *after* React replaces the panel, before its first paint.
    // Scrolling in the click handler exposes the top of the previous page.
    const content = workspace.current?.querySelector(":scope > main");
    if (page && content) {
      const scroller = content.closest("dialog") ?? window;
      if (!content.hasAttribute("data-restored-scroll")) scroller.scrollTo({ top: 0, behavior: "instant" });
      if (!ready.current) content.classList.add("settings-page-enter");

      const heading = content.querySelector("h1");
      if (heading && document.activeElement === document.body) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    }
    ready.current?.();
  }, [page]);

  function cancelTransition() {
    active.current?.skipTransition();
    active.current = null;
    ready.current?.();
  }

  useLayoutEffect(() => cancelTransition, []);

  function navigate(target: SettingsPage, drawerOpen: boolean, change: () => void) {
    // The previous click may still be waiting for the browser to take a snapshot.
    const pending = Boolean(ready.current);
    cancelTransition();
    if (target === page && !pending) return;

    // The mobile drawer already animates over the incoming panel.
    if (!page || drawerOpen || target === page || !document.startViewTransition ||
        document.documentElement.dataset.motion === "Reduced" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      change();
      return;
    }

    // Next updates usePathname asynchronously. Keep the previous view visible
    // until the new panel commits, even when the two pages differ in height.
    const transition = document.startViewTransition(() => {
      if (active.current !== transition) return;
      return new Promise<void>(resolve => {
        function finish() {
          window.clearTimeout(timeout);
          ready.current = null;
          resolve();
        }
        // A cancelled route change must never leave the document frozen.
        const timeout = window.setTimeout(finish, 450);
        ready.current = finish;
        change();
      });
    });
    active.current = transition;
    transition.types?.add("settings");
    transition.ready.catch(() => { /* Another click can supersede this transition. */ });
    transition.finished.then(() => {
      if (active.current === transition) active.current = null;
    });
  }

  return { workspace, navigate };
}
