import type { ReactNode } from "react";
import "./project-viewport.css";

export default function ProjectLayout({ children }: { children: ReactNode }) {
  return <div className="project-route">{children}</div>;
}
