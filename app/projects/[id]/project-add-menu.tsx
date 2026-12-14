"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { Apple, Atom, BookOpen, BriefcaseBusiness, Camera, Check, ChevronRight, CodeXml, Folder, Info, Layers3, LayoutGrid, Monitor, Paperclip, Plus, Rocket, ScrollText, SlidersHorizontal, X } from "lucide-react";
import { captureBriefImage, readBriefImage, referencePhotoLimit } from "../../build/brief-images";
import type { BriefImage } from "../../build/brief-images";
import { readBriefText } from "../../build/brief-text";
import type { Project, Target } from "../../build/project-data";
import { listProjectSkills } from "../../build/project-skills";
import VeldronDBMark from "../../settings/connectors/veldrondb-mark";
import { settingsPageLabels } from "../../settings/settings-pages";
import ProjectAddFlyout from "./project-add-flyout";
import type { AddFlyout } from "./project-add-flyout";
import { GitHubMark, githubRepository } from "./project-tools";
import type { ProjectTool } from "./project-tools";
import type { WorkspaceSettingsTool } from "./project-workspace-settings";

const versions = [
  { id: "web", label: "Web", detail: "Website · Next.js", icon: Monitor },
  { id: "native", label: "Native App", detail: "React Native · iPhone and Android", icon: Atom },
  { id: "ios", label: "iOS (Swift)", detail: "Swift / SwiftUI", icon: Apple },
  { id: "android", label: "Android (Kotlin)", detail: "Kotlin / Jetpack Compose", icon: CodeXml },
] as const;
const acceptedFiles = "image/*,.txt,.md,text/plain,text/markdown";

type Destination = WorkspaceSettingsTool | Extract<ProjectTool, "repository" | "database"> | "settings";

type Props = {
  project: Project;
  importing: boolean;
  dictating: boolean;
  onImporting: (importing: boolean) => void;
  onStatus: (message: string) => void;
  onAddText: (text: string) => string;
  onAddPhotos: (photos: BriefImage[]) => string;
  onRemovePhoto: (id: string) => void;
  onToggleVersion: (target: Target) => void;
  onSkillChange: (id: string, enabled: boolean) => void;
  onOpen: (destination: Destination, anchor: HTMLButtonElement, addItem: boolean) => void;
};

function Row({ icon, label, detail, checked, disabled, opensDialog, platform, onClick }: {
  icon: ReactNode; label: string; detail?: string; checked?: boolean; disabled?: boolean; opensDialog?: boolean; platform?: Target; onClick: () => void;
}) {
  return <button type="button" className="project-add-row" data-platform={platform} disabled={disabled} aria-pressed={checked}
    aria-haspopup={opensDialog ? "dialog" : undefined} onClick={onClick}>
    <span className="project-add-icon" aria-hidden="true">{icon}</span>
    <span>{label}{detail && <small>{detail}</small>}</span>
    {checked !== undefined && <Check size={16} aria-hidden="true" className="project-add-check" />}
  </button>;
}

export default function ProjectAddMenu({ project, importing, dictating, onImporting, onStatus, onAddText, onAddPhotos, onRemovePhoto, onToggleVersion, onSkillChange, onOpen }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const projectTrigger = useRef<HTMLButtonElement>(null);
  const githubTrigger = useRef<HTMLButtonElement>(null);
  const skillsTrigger = useRef<HTMLButtonElement>(null);
  const connectorsTrigger = useRef<HTMLButtonElement>(null);
  const knowledgeTrigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const toggledVersion = useRef<Target>(undefined);
  const [open, setOpen] = useState(false);
  const [flyout, setFlyout] = useState<AddFlyout>();
  const photoList = useRef<HTMLDetailsElement>(null);
  const photos = project.images ?? [];
  const repository = githubRepository(project.repository ?? "");
  const activeFlyout = open ? flyout : undefined;
  const activeTargets = project.targets ?? [project.target];
  const currentVersions = versions.filter(({ id }) => activeTargets.includes(id));
  const availableVersions = versions.filter(({ id }) => !activeTargets.includes(id));
  const noteCount = project.knowledge?.notes.length ?? 0;
  const knowledgeStatus = project.knowledge?.enabled ? "Enabled notes are used in new build plans." : "Project memory is off.";

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      const menu = root.current;
      if (menu && !event.composedPath().includes(menu)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  useLayoutEffect(() => {
    if (open && panel.current) panel.current.scrollTop = 0;
  }, [open]);

  useLayoutEffect(() => {
    const target = toggledVersion.current;
    toggledVersion.current = undefined;
    if (activeFlyout === "versions" && target) {
      root.current?.querySelector<HTMLButtonElement>(`#project-versions-options button[data-platform="${target}"]`)?.focus();
    }
  }, [activeFlyout, project.targets]);

  function close() {
    setOpen(false);
    setFlyout(undefined);
    trigger.current?.focus({ preventScroll: true });
  }

  function closeFlyout(kind: AddFlyout) {
    setFlyout(undefined);
    const anchors = { versions: projectTrigger, github: githubTrigger, skills: skillsTrigger, connectors: connectorsTrigger, knowledge: knowledgeTrigger };
    anchors[kind].current?.focus({ preventScroll: true });
  }

  function toggleVersion(target: Target) {
    toggledVersion.current = target;
    onToggleVersion(target);
  }

  function chooseFiles(photosOnly = false) {
    const picker = input.current;
    if (!picker) return;
    close();
    picker.accept = photosOnly ? "image/*" : acceptedFiles;
    picker.click();
  }

  async function importFiles(event: ChangeEvent<HTMLInputElement>) {
    const fileInput = event.currentTarget;
    const files = Array.from(fileInput.files ?? []);
    fileInput.value = "";
    if (!files.length) return;
    const pictures = files.filter((file) => file.type.startsWith("image/"));
    const textFiles = files.filter((file) => !file.type.startsWith("image/"));
    const room = Math.max(0, referencePhotoLimit - photos.length);
    onImporting(true);
    try {
      const [texts, images] = await Promise.all([
        Promise.allSettled(textFiles.slice(0, referencePhotoLimit).map(readBriefText)),
        Promise.allSettled(pictures.slice(0, room).map(readBriefImage)),
      ]);
      if (!fileInput.isConnected) return;
      const text = texts.flatMap((result) => result.status === "fulfilled" ? [result.value.trim()] : []).filter(Boolean).join("\n\n");
      const added = images.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      const feedback = [text && onAddText(text), added.length > 0 && onAddPhotos(added)];
      if (texts.some((result) => result.status === "rejected")) feedback.push("Choose readable .txt or .md files.");
      else if (textFiles.length && !text) feedback.push("The selected text files were empty.");
      if (added.length !== images.length) feedback.push("Some photos couldn’t be opened.");
      if (pictures.length > room) feedback.push(`A project can hold up to ${referencePhotoLimit} photos.`);
      if (textFiles.length > referencePhotoLimit) feedback.push(`Read the first ${referencePhotoLimit} text files.`);
      onStatus(feedback.filter(Boolean).join(" "));
    } finally {
      if (fileInput.isConnected) onImporting(false);
    }
  }

  async function takeScreenshot() {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onStatus("Choose a saved screenshot to add it to the project.");
      chooseFiles(true);
      return;
    }
    close();
    onImporting(true);
    try {
      const screenshot = await captureBriefImage();
      if (root.current) onStatus(onAddPhotos([screenshot]));
    } catch (error) {
      if (root.current && !(error instanceof DOMException && error.name === "NotAllowedError")) {
        onStatus("Couldn’t take a screenshot. You can add a saved image instead.");
      }
    } finally {
      if (root.current) onImporting(false);
    }
  }

  function openTool(destination: Destination, addItem = false) {
    const anchor = trigger.current;
    if (!anchor) return;
    close();
    onOpen(destination, anchor, addItem);
  }

  return <div className="project-add-menu" ref={root} onBlur={(event) => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={(event) => {
    if (!open || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    if (activeFlyout) closeFlyout(activeFlyout);
    else close();
  }}>
    <input ref={input} type="file" accept={acceptedFiles} multiple hidden onChange={(event) => void importFiles(event)} />
    <button ref={trigger} className="icon-button" type="button" aria-label="Add to message or project" aria-expanded={open} aria-controls="project-add-options" onClick={() => {
      if (open) close();
      else {
        if (photoList.current) photoList.current.open = false;
        setFlyout(undefined);
        setOpen(true);
      }
    }}><Plus size={18} aria-hidden="true" /></button>
    <div ref={panel} id="project-add-options" className="composer-menu-panel project-add-panel" role="group" aria-label="Add options" data-open={open} inert={!open}>
      <div className="project-add-group">
        <Row icon={<Paperclip />} label="Add files or photos" disabled={importing || dictating} onClick={() => chooseFiles()} />
        <Row icon={<Camera />} label="Take a screenshot" disabled={importing || dictating || photos.length >= referencePhotoLimit} onClick={() => void takeScreenshot()} />
        {photos.length > 0 && <details className="project-add-photo-list" ref={photoList}>
          <summary>Reference photos ({photos.length})</summary>
          <ul className="project-add-references" aria-label="Project reference photos">
            {photos.map((photo) => <li key={photo.id}>
              <img src={photo.src} alt="" width={32} height={32} />
              <span title={photo.name}>{photo.name}</span>
              <button type="button" className="icon-button" aria-label={`Remove ${photo.name}`} onClick={() => {
                const focus = photos.length === 1 ? trigger.current : photoList.current?.querySelector("summary");
                focus?.focus({ preventScroll: true });
                onRemovePhoto(photo.id);
              }}><X size={15} aria-hidden="true" /></button>
            </li>)}
          </ul>
        </details>}
        <button ref={projectTrigger} type="button" className="project-add-row" aria-expanded={activeFlyout === "versions"}
          aria-controls="project-versions-options" onClick={() => activeFlyout === "versions" ? closeFlyout("versions") : setFlyout("versions")}>
          <span className="project-add-icon" aria-hidden="true"><Folder /></span>
          <span>Add to project</span><ChevronRight size={15} aria-hidden="true" />
        </button>
        <button ref={githubTrigger} type="button" className="project-add-row" aria-expanded={activeFlyout === "github"}
          aria-controls="project-github-options" onClick={() => activeFlyout === "github" ? closeFlyout("github") : setFlyout("github")}>
          <span className="project-add-icon" aria-hidden="true"><GitHubMark size={16} /></span>
          <span>Add from GitHub</span><ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="project-add-group">
        <button ref={skillsTrigger} type="button" className="project-add-row" aria-expanded={activeFlyout === "skills"}
          aria-controls="project-skills-options" onClick={() => activeFlyout === "skills" ? closeFlyout("skills") : setFlyout("skills")}>
          <span className="project-add-icon" aria-hidden="true"><ScrollText /></span>
          <span>Skills</span><ChevronRight size={15} aria-hidden="true" />
        </button>
        <button ref={connectorsTrigger} type="button" className="project-add-row" aria-expanded={activeFlyout === "connectors"}
          aria-controls="project-connectors-options" onClick={() => activeFlyout === "connectors" ? closeFlyout("connectors") : setFlyout("connectors")}>
          <span className="project-add-icon" aria-hidden="true"><LayoutGrid /></span>
          <span>Connectors</span><ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>
      <div className="project-add-group">
        <button ref={knowledgeTrigger} type="button" className="project-add-row" aria-expanded={activeFlyout === "knowledge"}
          aria-controls="project-knowledge-options" onClick={() => activeFlyout === "knowledge" ? closeFlyout("knowledge") : setFlyout("knowledge")}>
          <span className="project-add-icon" aria-hidden="true"><BookOpen /></span>
          <span>Knowledge</span><ChevronRight size={15} aria-hidden="true" />
        </button>
        <Row icon={<Layers3 />} label={settingsPageLabels.stacks} detail="Platform presets and preferences" opensDialog onClick={() => openTool("stacks")} />
        <Row icon={<Rocket />} label="Deploy" detail="Deployment settings" onClick={() => openTool("deployment")} />
      </div>
      <div className="project-add-group">
        <Row icon={<SlidersHorizontal />} label="Settings" onClick={() => openTool("settings")} />
      </div>
    </div>
    <ProjectAddFlyout kind="versions" label="Add to project" open={activeFlyout === "versions"} anchor={projectTrigger}
      parentMenu={panel} addButton={trigger} onBack={() => closeFlyout("versions")}>
      {currentVersions.length > 0 && <div className="project-add-group">
        <h3>In this project</h3>
        {currentVersions.map(({ id, label, icon: Icon }) => <Row key={id} label={label} platform={id}
          icon={<Icon className="project-platform-icon" />} detail="Already in this project" checked
          onClick={() => toggleVersion(id)} />)}
      </div>}
      {availableVersions.length > 0 && <div className="project-add-group">
        <h3>Add a version</h3>
        {availableVersions.map(({ id, label, detail, icon: Icon }) => {
          const changesMobileStack = id === "native" ? activeTargets.includes("ios") || activeTargets.includes("android")
            : (id === "ios" || id === "android") && activeTargets.includes("native");
          return <Row key={id} label={label} platform={id} icon={<Icon className="project-platform-icon" />} checked={false}
            detail={changesMobileStack ? `${detail} · Switches the mobile stack` : detail}
            onClick={() => toggleVersion(id)} />;
        })}
      </div>}
    </ProjectAddFlyout>
    <ProjectAddFlyout kind="github" label="Add from GitHub" open={activeFlyout === "github"} anchor={githubTrigger}
      parentMenu={panel} addButton={trigger} onBack={() => closeFlyout("github")}>
      <h3>Add GitHub</h3>
      <p>Connect your account to choose a repository for this project.</p>
      <div className="project-add-group">
        <a className="project-add-row" href={`/api/github/connect?project=${encodeURIComponent(project.id)}`}
          rel="noreferrer" onClick={close}>
          <span className="project-add-icon" aria-hidden="true"><GitHubMark size={16} /></span>
          <span>Connect GitHub</span>
        </a>
        {repository && <Row icon={<Paperclip />} label="Add repository link to message" disabled={dictating} onClick={() => {
          close();
          onStatus(onAddText(repository));
        }} />}
      </div>
    </ProjectAddFlyout>
    <ProjectAddFlyout kind="skills" label="Skills" open={activeFlyout === "skills"} anchor={skillsTrigger}
      parentMenu={panel} addButton={trigger} onBack={() => closeFlyout("skills")}>
      <div className="project-add-group">
        {listProjectSkills(project.skills).map(({ id, name, enabled }) => <Row key={id} icon={<ScrollText />} label={name}
          detail={enabled ? "On · Used in new plans" : "Off"} checked={enabled} onClick={() => onSkillChange(id, !enabled)} />)}
      </div>
      <div className="project-add-group">
        <Row icon={<BriefcaseBusiness />} label="Manage skills" opensDialog onClick={() => openTool("skills")} />
        <Row icon={<Plus />} label="Add skill" opensDialog onClick={() => openTool("skills", true)} />
      </div>
    </ProjectAddFlyout>
    <ProjectAddFlyout kind="connectors" label="Connectors" open={activeFlyout === "connectors"} anchor={connectorsTrigger}
      parentMenu={panel} addButton={trigger} onBack={() => closeFlyout("connectors")}>
      <div className="project-add-group">
        <Row icon={<GitHubMark size={16} />} label="GitHub" detail={repository ? "Repository link saved" : "Link a repository"}
          opensDialog onClick={() => openTool("repository")} />
        <Row icon={<VeldronDBMark size={16} />} label="VeldronDB" detail="Your database" opensDialog onClick={() => openTool("database")} />
      </div>
      <div className="project-add-group">
        <Row icon={<Info />} label="More information" detail="Any API you want" opensDialog onClick={() => openTool("connectors")} />
      </div>
    </ProjectAddFlyout>
    <ProjectAddFlyout kind="knowledge" label="Knowledge" open={activeFlyout === "knowledge"} anchor={knowledgeTrigger}
      parentMenu={panel} addButton={trigger} onBack={() => closeFlyout("knowledge")}>
      <p>{noteCount ? `${noteCount} saved ${noteCount === 1 ? "note" : "notes"}. ${knowledgeStatus}` : "No knowledge yet. Add it in Settings. Enabled notes are used in new build plans."}</p>
      <div className="project-knowledge-actions">
        <button type="button" aria-haspopup="dialog" onClick={() => openTool("knowledge")}>
          <BriefcaseBusiness size={16} aria-hidden="true" />Manage knowledge
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => openTool("knowledge", true)}>
          <Plus size={16} aria-hidden="true" />Add knowledge
        </button>
      </div>
    </ProjectAddFlyout>
  </div>;
}
