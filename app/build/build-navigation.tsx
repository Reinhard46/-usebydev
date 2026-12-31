import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bookmark,
  Box,
  ChevronDown,
  ChevronsLeft,
  CircleHelp,
  Folder,
  Globe,
  Images,
  LayoutGrid,
  Palette,
  Plus,
  Search,
  Settings,
  Star,
  Trash2,
  UsersRound,
} from "lucide-react";
import type { Usage } from "./build-usage";
import type { Shelf } from "./library";
import "./build-navigation.css";

export const tools = [
  ["Asset library", Images],
  ["Brand kit", Palette],
  ["Saved prompts", Bookmark],
] as const;
export type Tool = (typeof tools)[number][0];
export type Picker = Tool | "Templates" | "New project";

function Group({ name, children }: { name: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="rail-group">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {name}
        <ChevronDown size={15} />
      </button>
      <nav aria-label={name} hidden={!open}>
        {children}
      </nav>
    </div>
  );
}

export default function BuildNavigation({
  active,
  visit,
  pick,
  toggle,
  shared,
  settings,
  help,
  usage,
  failed,
  busy,
  ready,
  settingsButton,
}: {
  active: Shelf | "Build";
  visit: (name: Shelf | "Build", search?: boolean) => void;
  pick: (name: Picker) => void;
  toggle: () => void;
  shared: () => void;
  settings: () => void;
  help: () => void;
  usage?: Usage;
  failed: boolean;
  busy: boolean;
  ready: boolean;
  settingsButton: (el: HTMLButtonElement | null) => void;
}) {
  const [shortcutKey, setShortcutKey] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcutKey("⌘ K");
  }, []);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        e.altKey ||
        e.shiftKey ||
        e.key.toLowerCase() !== "k" ||
        e.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      if (!e.repeat) visit("My projects", true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [visit]);
  function item(name: string, Icon: typeof Box, action: () => void, disabled = false) {
    return (
      <button
        key={name}
        type="button"
        className={"nav-item" + (active === name ? " current" : "")}
        aria-current={active === name ? "page" : undefined}
        disabled={disabled}
        onClick={action}
      >
        <Icon size={17} aria-hidden />
        {name}
      </button>
    );
  }
  const left = usage?.platformFull ? 0 : usage?.remaining;
  return (
    <>
      <div className="rail-heading">
        <a
          className="brand"
          href="/build"
          aria-label="UseByDev"
          onClick={(e) => {
            if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
              e.preventDefault();
              visit("Build");
            }
          }}
        >
          <Image className="brand-mark" src="/favicon.svg" alt="" width={34} height={34} loading="eager" />
          <span className="brand-wordmark" dir="ltr">
            Use<span className="brand-by">By</span>
            <span className="brand-dev">Dev</span>
          </span>
        </a>
        <button type="button" className="icon-button" aria-label="Collapse navigation" onClick={toggle}>
          <ChevronsLeft size={18} />
        </button>
      </div>
      <div className="sidebar-main">
        <button type="button" className="rail-new" disabled={busy} onClick={() => pick("New project")}>
          <Plus size={18} />
          New project
        </button>
        <button
          type="button"
          className="rail-search"
          aria-keyshortcuts="Meta+k Control+k"
          onClick={() => visit("My projects", true)}
        >
          <Search size={16} />
          Search projects<kbd aria-hidden>{shortcutKey}</kbd>
        </button>
        <Group name="Workspace">
          {item("Build", Box, () => visit("Build"))}
          {item("My projects", Folder, () => visit("My projects"))}
          {item("Favorites", Star, () => visit("Favorites"))}
          {item("Templates", LayoutGrid, () => pick("Templates"))}
          {item("Shared projects", UsersRound, shared, busy || !ready)}
          {item("Published websites", Globe, () => visit("Published websites"))}
          {item("Trash", Trash2, () => visit("Trash"))}
        </Group>
        <Group name="Creative tools">{tools.map(([name, Icon]) => item(name, Icon, () => pick(name)))}</Group>
      </div>
      <div className="sidebar-footer">
        <button
          type="button"
          className="rail-usage"
          onClick={() => window.dispatchEvent(new Event("build-usage-change"))}
          title="Refresh daily AI allowance"
          aria-label="Refresh daily AI allowance"
        >
          <span>AI requests left</span>
          <span>
            {failed ? "Retry" : usage?.platformFull ? "Limit reached" : usage ? left + " / " + usage.limit : "…"}
          </span>
          <span className="rail-meter">
            <span
              style={{
                width:
                  !failed && usage?.limit
                    ? Math.max(0, Math.min(100, ((left ?? 0) * 100) / usage.limit)) + "%"
                    : 0,
              }}
            />
          </span>
        </button>
        {item("Help Centre", CircleHelp, help)}
        <button type="button" className="nav-item" ref={settingsButton} onClick={settings}>
          <Settings size={17} />
          Settings
        </button>
      </div>
    </>
  );
}
