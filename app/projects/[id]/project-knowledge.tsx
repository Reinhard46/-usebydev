"use client";

import type { RefObject } from "react";
import { BrainCircuit } from "lucide-react";
import type { Project } from "../../build/project-data";
import { KnowledgeEditor } from "../../settings/knowledge/knowledge-settings";
import WorkspaceDrawer from "./workspace-drawer";

export default function ProjectKnowledge({ anchor, project, onProjectsChange, onClose }: {
  anchor: RefObject<HTMLElement | null>;
  project: Project;
  onProjectsChange: (projects: Project[]) => void;
  onClose: () => void;
}) {
  return <WorkspaceDrawer anchor={anchor} extendToBottom title="Project knowledge" subtitle={<p>{project.name}</p>}
    icon={<BrainCircuit size={20} aria-hidden="true" />} onClose={onClose}>
    <KnowledgeEditor project={project} onProjectsChange={onProjectsChange} />
  </WorkspaceDrawer>;
}
