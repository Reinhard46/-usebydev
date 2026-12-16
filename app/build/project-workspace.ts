import { projectDeployment } from "../settings/deployment/preferences";
import { makeDemoTurn } from "./demo-chat";
import type { ChatTurn, DemoTurn } from "./demo-chat";
import { activeKnowledgeNotes } from "./knowledge";
import { createCheckpoint, projectPlatforms } from "./project-data";
import type { Project, WorkspaceProject } from "./project-data";
import { activeSkillInstructions } from "./project-skills";

export function ensureProjectWorkspace(project: Project, plan?: DemoTurn, turns?: ChatTurn[], scope: string | null = null): WorkspaceProject {
  if (project.workspace) return { ...project, workspace: project.workspace };

  const initialPlan = plan ?? makeDemoTurn(
    project.prompt,
    project.prompt,
    projectPlatforms(project).map(({ name }) => name),
    project.planMode === "quick",
    {
      deploymentTarget: projectDeployment(project, scope),
      stackPreferences: project.stackPreferences,
      notes: activeKnowledgeNotes(scope, project.knowledge),
      skillInstructions: activeSkillInstructions(project.skills),
    },
  );
  const workspace = { plan: initialPlan, turns: turns ?? [initialPlan] };
  const openedProject = { ...project, workspace };
  return { ...openedProject, checkpoints: project.checkpoints ?? [createCheckpoint(openedProject, "initial")] };
}
