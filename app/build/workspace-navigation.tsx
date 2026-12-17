import Image from "next/image";
import Link from "next/link";
import { Box, PanelsTopLeft, Plus, Settings } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";
import SidebarProjects from "./sidebar-projects";

type Navigate = NonNullable<ComponentProps<typeof Link>["onNavigate"]>;

export default function WorkspaceNavigation({
  projects, emptyMessage, activeProjectId, onProjectClick, onProjectNavigate,
  onBuildNavigate, onNewProjectNavigate, onSettingsNavigate, settingsRef, children,
}: Pick<ComponentProps<typeof SidebarProjects>, "projects" | "emptyMessage" | "activeProjectId" | "onProjectClick" | "onProjectNavigate"> & {
  onBuildNavigate?: Navigate;
  onNewProjectNavigate?: Navigate;
  onSettingsNavigate?: Navigate;
  settingsRef?: Ref<HTMLAnchorElement>;
  children?: ReactNode;
}) {
  return <>
    <Link className="brand" href="/build" aria-label="UseByDev" onNavigate={onBuildNavigate}>
      <Image className="brand-mark" src="/favicon.svg" alt="" width={34} height={34} loading="eager" />
      <span className="brand-wordmark" dir="ltr">Use<span className="brand-by">By</span><span className="brand-dev">Dev</span></span>
    </Link>
    <div className="sidebar-main">
      <nav aria-label="Main">
        <Link className="nav-item current" href="/build" aria-current={activeProjectId ? undefined : "page"} onNavigate={onBuildNavigate}>
          <Box size={18} aria-hidden="true" />Build
        </Link>
        <Link className="nav-item" href={activeProjectId ? "/studio?project=" + encodeURIComponent(activeProjectId) : "/studio"} onNavigate={activeProjectId ? onBuildNavigate : undefined}>
          <PanelsTopLeft size={18} aria-hidden="true" />Studio
        </Link>
      </nav>
      {children}
      <SidebarProjects projects={projects} emptyMessage={emptyMessage} activeProjectId={activeProjectId}
        onProjectClick={onProjectClick} onProjectNavigate={onProjectNavigate}
        newProject={<Link className="icon-button" href="/build#brief" aria-label="New project" onNavigate={onNewProjectNavigate}><Plus size={15} aria-hidden="true" /></Link>} />
    </div>
    <div className="sidebar-footer">
      <Link ref={settingsRef} className="nav-item" href="/settings/profile" onNavigate={onSettingsNavigate}>
        <Settings size={18} aria-hidden="true" />Settings
      </Link>
    </div>
  </>;
}
