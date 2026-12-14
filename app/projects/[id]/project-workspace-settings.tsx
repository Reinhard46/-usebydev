"use client";

import { useRef, useState } from "react";
import type { ComponentProps, RefObject } from "react";
import type { useAppearance } from "../../build/appearance";
import { BuildWorkspace } from "../../build/build-workspace";
import type { SettingsPage } from "../../settings/settings-pages";
import type { ProjectStackSelection } from "../../settings/stacks/stacks-settings";
import { useProjectPopover } from "./project-popover";
import ProjectToolsPanel from "./project-tools";

export type WorkspaceSettingsTool = "deployment" | "stacks" | "knowledge" | "skills" | "connectors";

export default function ProjectWorkspaceSettings({ initialPage, projectId, projectStack, appearance, dialog, onBack, onPageChange, addKnowledge, addSkill, githubPanel }: {
  initialPage: SettingsPage;
  projectId: string;
  projectStack: ProjectStackSelection;
  appearance: ReturnType<typeof useAppearance>;
  dialog: RefObject<HTMLDialogElement | null>;
  onBack: () => void;
  onPageChange: (page: SettingsPage) => void;
  addKnowledge: boolean;
  addSkill: boolean;
  githubPanel: Omit<ComponentProps<typeof ProjectToolsPanel>, "tool" | "dialog" | "onClose">;
}) {
  const repositoryDialog = useRef<HTMLDialogElement>(null);
  const [githubOpen, setGitHubOpen] = useState(false);
  useProjectPopover(dialog);

  return <>
    <dialog ref={dialog} className="project-tool-panel project-workspace-settings-screen" aria-label="Workspace settings" onCancel={(event) => {
      event.preventDefault();
      onBack();
    }}>
      <div className="project-tool-card">
        <BuildWorkspace initialSettingsPage={initialPage} projectStack={projectStack} appearance={appearance}
          settingsProjectId={projectId} addKnowledge={addKnowledge} addSkill={addSkill}
          onReturnToProject={onBack} onSettingsPageChange={onPageChange} onManageGitHub={() => setGitHubOpen(true)} />
      </div>
    </dialog>
    {githubOpen && <ProjectToolsPanel {...githubPanel} tool="repository" dialog={repositoryDialog} onClose={() => setGitHubOpen(false)} />}
  </>;
}
