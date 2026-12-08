import { useId } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import type { Project } from "./project-data";

export default function SidebarProjects({ projects, newProject, emptyMessage, activeProjectId, onProjectClick, onProjectNavigate }: {
  projects: Pick<Project, "id" | "name">[] | undefined;
  newProject: ReactNode;
  emptyMessage: string;
  activeProjectId?: string;
  onProjectClick?: () => void;
  onProjectNavigate?: (event: { preventDefault: () => void }, id: string) => void;
}) {
  const heading = useId();

  return <section className="sidebar-projects" aria-labelledby={heading}>
    <div className="sidebar-projects-heading">
      <h3 id={heading} className="sidebar-projects-label">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.4"
          strokeLinecap="round" strokeLinejoin="round" focusable="false" aria-hidden="true">
          <path d="M3 9.5V2.9a1.2 1.2 0 0 1 1.2-1.2h4.1L11.7 5v5.2M8.3 1.7V5h3.4" />
          <path d="M3 11v.3m.8 1.2h.4m1.8 0h.4m1.8 0h.4m1.8 0h.4" />
        </svg>
        My projects <small>{projects?.length ?? 0}</small>
      </h3>
      {newProject}
    </div>
    {projects && (projects.length ? <nav className="sidebar-project-links" aria-label="Saved projects">
      {projects.map(({ id, name }) => <Link key={id} href={`/projects/${encodeURIComponent(id)}`}
        className={`nav-item sidebar-project-link${activeProjectId === id ? " current" : ""}`}
        aria-current={activeProjectId === id ? "page" : undefined} data-tooltip={name}
        onClick={onProjectClick} onNavigate={onProjectNavigate ? (event) => onProjectNavigate(event, id) : undefined}>
        <span className="sidebar-project-icons" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 16 16" focusable="false">
            <rect x="1" y="2.5" width="14" height="9" fill="#f32f53" stroke="#000" />
            <text x="8" y="8.6" fill="#fff" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="4.2" fontWeight="700">WEB</text>
            <path d="M8 12v1.5M5 14h6" fill="none" stroke="#000" strokeWidth="1.15" strokeLinecap="round" />
          </svg>
          <svg className="sidebar-project-react" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" focusable="false">
            <ellipse cx="12" cy="12" rx="11" ry="4.3" />
            <ellipse cx="12" cy="12" rx="11" ry="4.3" transform="rotate(60 12 12)" />
            <ellipse cx="12" cy="12" rx="11" ry="4.3" transform="rotate(120 12 12)" />
            <circle cx="12" cy="12" r="1.65" fill="currentColor" stroke="none" />
          </svg>
        </span>
        <span className="sidebar-project-name">{name}</span>
      </Link>)}
    </nav> : <p>{emptyMessage}</p>)}
  </section>;
}
