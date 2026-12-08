"use client";

import type { RefObject } from "react";
import type { useAppearance } from "../../build/appearance";
import { BuildWorkspace } from "../../build/build-workspace";
import type { ProjectConnector } from "../../settings/connectors/connectors-settings";
import type { SettingsPage } from "../../settings/settings-pages";
import type { ProjectStackSelection } from "../../settings/stacks/stacks-settings";
import type { ChatSettings } from "../../settings/workspace-settings";
import { useProjectPopover } from "./project-popover";

export type WorkspaceSettingsTool = "deployment" | "stacks" | "knowledge" | "connectors" | "skills";

export default function ProjectWorkspaceSettings({ initialPage, projectId, projectStack, appearance, chat, dialog, onBack, onPageChange, onOpenConnector, addKnowledge, addSkill }: {
  initialPage: SettingsPage;
  projectId: string;
  projectStack: ProjectStackSelection;
  appearance: ReturnType<typeof useAppearance>;
  chat: ChatSettings;
  dialog: RefObject<HTMLDialogElement | null>;
  onBack: () => void;
  onPageChange: (page: SettingsPage) => void;
  onOpenConnector: (connector: ProjectConnector) => void;
  addKnowledge: boolean;
  addSkill: boolean;
}) {
  useProjectPopover(dialog);

  return <dialog ref={dialog} className="project-tool-panel project-workspace-settings-screen" aria-label="Workspace settings" onCancel={(event) => {
    event.preventDefault();
    onBack();
  }}>
    <div className="project-tool-card">
      <BuildWorkspace initialSettingsPage={initialPage} projectStack={projectStack} appearance={appearance} chat={chat}
        settingsProjectId={projectId} addKnowledge={addKnowledge} addSkill={addSkill}
        onReturnToProject={onBack} onSettingsPageChange={onPageChange} onOpenConnector={onOpenConnector} />
    </div>
  </dialog>;
}
