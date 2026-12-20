"use client";

import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  LayoutDashboard, Users, FolderKanban, Rocket, LifeBuoy, Database, KeyRound, DatabaseBackup,
  Activity, CreditCard, Layers3, ShieldCheck, MonitorSmartphone, ScrollText, PanelLeft,
  ChevronRight, CircleHelp, Bell, Menu, Search, X,
} from "lucide-react";
import { deploymentsPath, keysPath, overviewPath, projectsPath, sectionLabels } from "./destinations";
import "./admin.css";

const groups = [
  { title: "", items: [
    { label: "Overview", path: overviewPath, icon: LayoutDashboard },
  ] },
  { title: "Workspace", items: [
    { label: sectionLabels["users-teams"], path: "/admin/users-teams", icon: Users },
    { label: "Projects", path: projectsPath, icon: FolderKanban },
    { label: "Deployments", path: deploymentsPath, icon: Rocket },
    { label: sectionLabels.support, path: "/admin/support", icon: LifeBuoy },
  ] },
  { title: "Infrastructure", items: [
    { label: sectionLabels.database, path: "/admin/database", icon: Database },
    { label: "API Keys", path: keysPath, icon: KeyRound },
    { label: sectionLabels.backups, path: "/admin/backups", icon: DatabaseBackup },
    { label: sectionLabels["system-health"], path: "/admin/system-health", icon: Activity },
  ] },
  { title: "Commerce", items: [
    { label: sectionLabels["billing-usage"], path: "/admin/billing-usage", icon: CreditCard },
    { label: sectionLabels["plans-credits"], path: "/admin/plans-credits", icon: Layers3 },
  ] },
  { title: "Security", items: [
    { label: sectionLabels["roles-access"], path: "/admin/roles-access", icon: ShieldCheck },
    { label: sectionLabels.sessions, path: "/admin/sessions", icon: MonitorSmartphone },
    { label: sectionLabels["audit-log"], path: "/admin/audit-log", icon: ScrollText },
  ] },
] as const;

type Current = typeof groups[number]["items"][number]["label"];
const destinations: {label: string; path: string}[] = [
  ...groups.flatMap<{label: string; path: string}>(group => group.items),
  ...["OpenAI", "Stripe", "Senditto"].map(label => ({
    label, path: keysPath + "?provider=" + label.toLowerCase(),
  })),
];

const SidebarState = createContext<[boolean, React.Dispatch<React.SetStateAction<boolean>>] | null>(null);
export const AdminBack = createContext<RefObject<HTMLButtonElement | null> | null>(null);

export function AdminNavigationState({ children }: { children: ReactNode }) {
  const state = useState(false);
  return <SidebarState.Provider value={state}>{children}</SidebarState.Provider>;
}

function Navigation({ current, close }: { current: Current; close?: () => void }) {
  const back = useContext(AdminBack);
  return <>
    <div className="owner-brand">
      <Link href={overviewPath} prefetch={false} onClick={close} aria-label="UseByDev admin overview">
        <Image src="/favicon.svg" width={32} height={32} alt="" />
        <span>Use<span>By</span><b>Dev</b></span>
        <small>Admin</small>
      </Link>
      {close && <button type="button" aria-label="Close navigation" onClick={close}><X size={20}/></button>}
    </div>
    <nav aria-label="Admin">
      {groups.map(group => <div key={group.title} className="owner-group">
        {group.title && <h2>{group.title}</h2>}
        {group.items.map(({label, path, icon: Icon}) =>
          <Link key={path} href={path} prefetch={false} aria-current={label === current ? "page" : undefined}
            title={label} aria-label={label} onNavigate={event => {
              close?.();
              if (label !== current) return;
              event.preventDefault();
              // Respect the open panel's own pending-save and focus behavior.
              back?.current?.click();
            }}>
            <Icon size={18} aria-hidden/><span>{label}</span>
          </Link>
        )}
      </div>)}
    </nav>
  </>;
}

function AdminSearch() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const results = destinations.filter(({label}) => label.toLowerCase().includes(query.trim().toLowerCase()));

  function close() { setOpen(false); setQuery(""); setIndex(0); }
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || document.querySelector(".owner-drawer[open]")) return;
      event.preventDefault();
      if (!box.current?.contains(document.activeElement)) previous.current = document.activeElement as HTMLElement;
      setOpen(true);
    }
    function outside(event: PointerEvent) {
      if (!box.current?.contains(event.target as Node)) { previous.current = null; close(); }
    }
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
    };
  }, []);
  useEffect(() => {
    if (open) field.current?.focus({preventScroll:true});
  }, [open]);
  useEffect(() => {
    if (open) document.getElementById("owner-option-" + index)?.scrollIntoView({block:"nearest"});
  }, [open,index]);

  return <div className="owner-search" ref={box} data-open={open}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) close(); }}
    onKeyDown={event => {
      if (event.key === "Escape" && open) {
        event.preventDefault();
        event.stopPropagation();
        close();
        if (previous.current?.isConnected) { previous.current.focus({preventScroll:true}); previous.current = null; }
        else if (trigger.current?.offsetWidth) trigger.current.focus();
        else field.current?.blur();
      }
    }}>
    <button type="button" ref={trigger} className="owner-mobile" aria-label="Open admin search"
      onClick={() => setOpen(true)}><Search size={19}/></button>
    <form className="owner-search-box" role="search" autoComplete="off" onSubmit={event => event.preventDefault()}>
      <Search size={16} aria-hidden/>
      <input id="admin-page-search" type="search" role="combobox" data-1p-ignore="true" data-lpignore="true" aria-label="Search admin" placeholder="Search admin…"
        ref={field} autoComplete="off" value={query} aria-autocomplete="list" aria-expanded={open}
        aria-controls={open ? "owner-results" : undefined}
        aria-activedescendant={open && results[index] ? "owner-option-" + index : undefined}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onChange={event => {
          const input = event.currentTarget;
          // This searches page titles only. Ignore account autofill, including on restore.
          if (input.value.includes("@") || (CSS.supports("selector(:autofill)") && input.matches(":autofill"))) {
            input.value = "";
            close();
            return;
          }
          setQuery(input.value);
          setIndex(0);
          setOpen(true);
        }}
        onKeyDown={event => {
          if (event.key === "Enter" && open) {
            event.preventDefault();
            document.getElementById("owner-option-" + index)?.click();
          }
          if (["ArrowDown","ArrowUp"].includes(event.key) && results.length) {
            event.preventDefault();
            setIndex(i => (i + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
          }
        }}/>
      {open ? <button type="button" aria-label="Close search" onClick={() => { close(); trigger.current?.focus(); }}><X size={16}/></button> : <kbd>⌘ K</kbd>}
    </form>
    {open && <div className="owner-results" id="owner-results" role="listbox" aria-label="Admin pages">
      {results.map(({path,label},i) =>
        <a key={path} role="option" id={"owner-option-" + i} href={path} tabIndex={-1} aria-selected={i === index}
          onMouseDown={event => event.preventDefault()} onClick={close}>{label}<ChevronRight size={15}/></a>)}
      {!results.length && <p>No matching pages</p>}
    </div>}
  </div>;
}

export default function AdminShell({ current, children }: { current: Current; children: ReactNode }) {
  const [collapsed, setCollapsed] = useContext(SidebarState)!;
  const back = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 901px)");
    const resize = () => { if (desktop.matches) drawer.current?.close(); };
    desktop.addEventListener("change",resize);
    return () => desktop.removeEventListener("change",resize);
  }, []);
  return <AdminBack.Provider value={back}><div className="owner-console" data-collapsed={collapsed}>
    <aside><Navigation current={current}/></aside>
    <dialog className="owner-drawer" aria-label="Admin navigation" ref={drawer}
      onClick={event => { if (event.clientX > event.currentTarget.getBoundingClientRect().right) event.currentTarget.close(); }}>
      <Navigation current={current} close={() => drawer.current?.close()}/>
    </dialog>
    <div className="owner-content">
      <header>
        <div className="owner-crumb">
          <button type="button" className="owner-desktop" aria-label="Toggle navigation" aria-expanded={!collapsed}
            onClick={() => setCollapsed(value => !value)}><PanelLeft size={19}/></button>
          <button type="button" className="owner-mobile" aria-label="Open navigation"
            onClick={() => drawer.current?.showModal()}><Menu size={21}/></button>
          <Link href={overviewPath} prefetch={false}>Admin</Link><ChevronRight size={14} aria-hidden/>
          <strong>{current}</strong>
        </div>
        <AdminSearch/>
        <div className="owner-tools">
          <span className="owner-badge"><ShieldCheck size={16} aria-hidden/>Platform owner</span>
          <Link prefetch={false} href="/admin/support" aria-label="Support" title="Support"><CircleHelp size={19}/></Link>
          <Link prefetch={false} href="/settings/notifications" aria-label="Notification settings" title="Notification settings"><Bell size={19}/></Link>
          <Link prefetch={false} href="/settings/profile" className="owner-profile" aria-label="Owner profile" title="Owner profile">PO</Link>
        </div>
      </header>
      {children}
    </div>
  </div></AdminBack.Provider>;
}
