import Image from "next/image";
import Link from "next/link";
import type { Project } from "./project-data";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bookmark,
  Box,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  X,
  CircleHelp,
  Folder,
  Globe,
  Images,
  LayoutGrid,
  Palette,
  Plus,
  Settings,
  Star,
  Trash2,
  UsersRound,
} from "lucide-react";
import type { Usage } from "./build-usage";
import { focusProjectSearch } from "./project-search";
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
  searchField,
  favorites,
  mobile,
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
  visit: (name: Shelf | "Build") => void;
  searchField: ReactNode;
  favorites: Project[];
  mobile: boolean;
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
      if (e.repeat) return;
      if (!focusProjectSearch(true) && mobile) {
        document.querySelector<HTMLButtonElement>(".sidebar-toggle")?.click();
        requestAnimationFrame(() => focusProjectSearch(true));
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [mobile]);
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
          {mobile ? <X size={18} /> : <ChevronsLeft size={18} />}
        </button>
      </div>
      <div className="sidebar-main">
        <button type="button" className="rail-new" disabled={busy} onClick={() => pick("New project")}>
          <Plus size={18} />
          New project
        </button>
        {searchField}
        <Group name="Workspace">
          {item("Build", Box, () => visit("Build"))}
          {item("My projects", Folder, () => visit("My projects"))}
          {item("Templates", LayoutGrid, () => pick("Templates"))}
          {item("Shared projects", UsersRound, shared, busy || !ready)}
          {item("Published websites", Globe, () => visit("Published websites"))}
          {item("Trash", Trash2, () => visit("Trash"))}
        </Group>
        <Group name="Creative tools">{tools.map(([name, Icon]) => item(name, Icon, () => pick(name)))}</Group>
        {favorites.length > 0 && (
          <section className="rail-favorites" aria-label="Favorites">
            <div>
              <h2>Favorites <span>{favorites.length}</span></h2>
              <button type="button" aria-label="View all favorites" onClick={() => visit("Favorites")}>
                View all <ChevronRight size={14} />
              </button>
            </div>
            {favorites.slice(0, 3).map(project => (
              <Link className="nav-item" key={project.id} href={"/projects/" + encodeURIComponent(project.id)}
                prefetch={false} title={project.name}>
                <Star size={16} fill="currentColor" aria-hidden />
                <span>{project.name}</span>
              </Link>
            ))}
          </section>
        )}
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
