"use client";

import { originalRequest } from "../../build/ai";
import { ChatSearch } from "./chat-search";
import "./chat-composer.css";
import { EditReview } from "./edit-review";
import { PreviewChecks, PreviewStrip, previewState } from "./preview-progress";
import type { Verification } from "../preview-layout";
import type { PreviewReport } from "../website-frame";
import { readMode, readInterrupted } from "../../build/chat-state";
import { BuildUsage } from "../../build/build-usage";
import { IntentPicker, type Intent } from "../../build/intent";
import { startInitialBuild, useInitialBuild } from "../../build/initial-build";
import { BuildBrief, BuildProgress } from "./initial-build";

import { buildPlan, generatedSource, recentChat, websiteVersion } from "../../build/ai";
import { elapsed } from "../../build/build-time";
import { ChatWork, WorkSteps } from "../../build/chat-work";
import { VisualReference } from "../../build/visual-reference";
import { useBuilder } from "../../build/use-builder";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { ComponentProps, MouseEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { Activity, ArrowLeft, ArrowUp, BrainCircuit, Check, ChevronDown, CodeXml, Ellipsis, Eye, Globe2, History, Image as ImageIcon, Undo2, Redo2, ListChecks, Maximize2, Menu, MessageSquare, MessageSquareCode, Mic, Settings2, Minimize2, Monitor, MousePointer2, QrCode, Rocket, RotateCw, ScrollText, Settings, Share2, SlidersHorizontal, Smartphone, Sparkles, Square, SquareDashedMousePointer, X } from "lucide-react";
import { useAppearance } from "../../build/appearance";
import { referencePhotoLimit } from "../../build/brief-images";
import type { BriefImage } from "../../build/brief-images";
import ControlTooltips from "../../build/control-tooltips";
import DemoChat, { formatPlan, isPlanTurn, makeDemoTurn } from "../../build/demo-chat";
import type { ChatReply, DemoTurn } from "../../build/demo-chat";
import { briefLimit, joinBrief, joinDictation } from "../../build/brief-text";
import MicrophoneControls, { useDictation } from "../../build/microphone-controls";
import { activeKnowledgeNotes, emptyKnowledge } from "../../build/knowledge";
import type { ProjectKnowledge as Knowledge } from "../../build/knowledge";
import { useProjectStorage } from "../../build/project-scope";
import { projectDeployment } from "../../settings/deployment/preferences";
import { selectionVersion } from "../../settings/stacks/platforms";
import { repositoryChanged } from "../../github/repository-url";
import { createCheckpoint, planOptions, projectPlatforms, targets, toggleTargetSelection, workspaceSteps } from "../../build/project-data";
import type { PlanMode, Project, ProjectCheckpoint, ProjectWorkspace, Target, WorkspaceProject } from "../../build/project-data";
import { activeSkillInstructions } from "../../build/project-skills";
import { asksAboutProjectColors, asksAboutProjectIssue, projectColorIssue, projectIssues, reviewProjectRequest } from "../../build/project-smart-assistant";
import type { ProjectIssue } from "../../build/project-smart-assistant";
import { ensureProjectWorkspace } from "../../build/project-workspace";
import BuildActivity from "./build-activity";
import PreviewSectionPicker from "./preview-section-picker";
import PreviewSelectionBar from "./preview-selection-bar";
import { AuditMenu, AuditReport, inspectProject } from "./project-audit";
import type { AuditKind, AuditResults } from "./project-audit";
import ProjectAddMenu from "./project-add-menu";
import ProjectCode from "./project-code";
import ProjectKnowledge from "./project-knowledge";
import { closeAnimatedPanel } from "./project-popover";
import ProjectPreview from "./project-preview";
import ProjectSettings from "./project-settings";
import { useProjectChatPreferences } from "../../settings/chat-preferences";
import { isSettingsPage } from "../../settings/settings-pages";
import type { SettingsPage } from "../../settings/settings-pages";
import ProjectSplit from "./project-split";
import { useNotificationIdentity, addWorkspaceNotice } from "../../build/workspace-notices";
import ProjectTeam from "./project-team";
import ProjectToolsPanel, { GitHubMark, ToolButton } from "./project-tools";
import type { ProjectTool } from "./project-tools";
import ProjectWorkspaceSettings from "./project-workspace-settings";
import type { WorkspaceSettingsTool } from "./project-workspace-settings";
import { protectPhotos } from "../../build/managed-images";
import StoreSetup from "./store-setup";
import ImageEditor, { type MediaRequest } from "./image-editor";
import type { MediaChange } from "../website-media-data";
import { SaveStatus } from "../../build/save-status";
import "./workspace-updates.css";
import RestorePoints from "./restore-points";
import { siteContent, siteSections } from "../site-content";
import { parseWebsiteFiles, sameWebsiteFiles } from "../website-code-data";
import type { WebsiteFile } from "../website-code-data";
import { loadWebsiteFiles } from "../website-files";
import { inspectPreviewColors, planPreviewColorChange, reviewColorRequest } from "../website-preview-review";
import WebsiteFrame from "../website-frame";
import type { PreviewCaret, PreviewSelection, SectionTemplateChange, SelectionChange, SelectionEvent, SelectionTarget, TextControl, TextEditorEvent } from "../website-selection";
import "./project.css";
import "./workspace-tools.css";
import "./editor-improvements.css";
import "./editor-header.css";
import "./preview-progress.css";
import "./media-editor.css";
import { EditorTools, type EditorAction } from "./editor-tools";

function fitComposerMenu(menu: HTMLDetailsElement) {
  const pane = menu.closest(".project-conversation");
  if (!menu.parentElement || !pane) return;
  const row = menu.parentElement.getBoundingClientRect();
  const bounds = pane.getBoundingClientRect();
  const above = row.top - Math.max(0, bounds.top) - 14;
  const below = Math.min(window.innerHeight, bounds.bottom) - row.bottom - 10;
  const openBelow = above < 180 && below > above;
  menu.toggleAttribute("data-below", openBelow);
  menu.style.setProperty("--menu-room", Math.max(64, Math.floor(openBelow ? below : above)) + "px");
}

const headerIntegrations = [
  { tool: "source", label: "Code", icon: CodeXml },
  { tool: "repository", label: "GitHub", icon: GitHubMark },
] as const;

type ElementAction = "copy" | "todo" | "duplicate" | "chat";

function isWorkspaceSettingsTool(tool: string | undefined): tool is WorkspaceSettingsTool {
  return tool === "deployment" || tool === "stacks" || tool === "knowledge" || tool === "skills" || tool === "connectors";
}

function workspaceSettingsEntry(projectId: string): { page: WorkspaceSettingsTool; section: SettingsPage; addItem: boolean } | undefined {
  const state = window.history.state;
  const entry = state?.usebydevWorkspaceSettings;
  if (entry?.projectId === projectId && isWorkspaceSettingsTool(entry.page)) {
    return {
      page: entry.page,
      section: isSettingsPage(entry.section) ? entry.section : entry.page,
      addItem: entry.addItem === true || (entry.page === "knowledge" && entry.addKnowledge === true),
    };
  }
  if (state?.usebydevDeploymentProject === projectId) return { page: "deployment", section: "deployment", addItem: false };
}

export default function ProjectPage() {
  const projectStore = useProjectStorage();
  const { loadProjects, saveProject, saveBuildSettings, saveSkillChange, projectStorageKey, userId: draftOwner } = projectStore;
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project>();
  const [loadedId, setLoadedId] = useState("");
  const [intent, setIntent] = useState<Intent>("build");
  const [replaceRequest, setReplaceRequest] = useState<{question:string;base?:DemoTurn;files?:WebsiteFile[]}>();
  const [interrupted, setInterrupted] = useState<ReturnType<typeof readInterrupted>>();
  const [typingNext, setTypingNext] = useState(false);
  const draftRevision = useRef(0);
  const [lastRequest, setLastRequest] = useState<{
    question: string; mode: "project" | "plan" | "build" | "ask"; base?: DemoTurn; target?: PreviewSelection;
  }>();
  const [writingExpanded, setWritingExpanded] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState<HTMLButtonElement>();
  const closeEditorMenu = useCallback(() => setMenuAnchor(undefined), []);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [reference, setReference] = useState<{project: string; photo: BriefImage}>();
  const selectedPhoto = reference?.project === id
    ? project?.images?.find(image => image.id === reference.photo.id && image.src === reference.photo.src)
    : undefined;
  const [smartOpen, setSmartOpen] = useState(false);
  const [readingTurn, setReadingTurn] = useState<ChatReply>();
  const [previewReviewMode, setPreviewReviewMode] = useState(false);
  const [previewReview, setPreviewReview] = useState<ChatReply>();
  const [importingFiles, setImportingFiles] = useState(false);
  const dictation = useDictation();
  const { active: dictating, preview: speech } = dictation;
  const [status, setStatus] = useState("");
  const [storageWarning, setStorageWarning] = useState("");
  const [mobile, setMobile] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [wideChat, setWideChat] = useState(false);
  const [pane, setPane] = useState<"chat" | "preview">("preview");
  const [workspaceView, setWorkspaceView] = useState<"activity" | "chat">("activity");
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeVisited, setCodeVisited] = useState(false);
  const [codeDirty, setCodeDirty] = useState(false);
  const [codeActions, setCodeActions] = useState<HTMLDivElement | null>(null);
  const [previewRevision, setPreviewRevision] = useState(0);
  const [tool, setTool] = useState<ProjectTool | "restore" | "knowledge-notes" | "audit" | "settings" | "team" | WorkspaceSettingsTool>();
  const [startAddingSettingsItem, setStartAddingSettingsItem] = useState(false);
  const [headerAnchor, setHeaderAnchor] = useState<HTMLButtonElement>();
  const [audit, setAudit] = useState<AuditResults>();
  const [accessAnchor, setAccessAnchor] = useState<HTMLButtonElement>();
  const [settingsAnchor, setSettingsAnchor] = useState<HTMLButtonElement>();
  const [section, setSection] = useState("");
  const [sectionRevision, setSectionRevision] = useState(0);
  const [storeOpen,setStoreOpen]=useState(false);
  const [media, setMedia] = useState<MediaRequest>();
  const [mediaDirty, setMediaDirty] = useState(false);
  const [mediaPreview, setMediaPreview] = useState<MediaChange>();
  const [mediaAction, setMediaAction] = useState<{ kind: "replace" | "crop" }>();
  const mediaButton = useRef<HTMLButtonElement>(null);
  const mediaId = useRef(0);
  const [savedView,setSavedView]=useState<WebsiteFile[]>();
  const [selecting, setSelecting] = useState(false);
  const [selection, setSelection] = useState<PreviewSelection>();
  const currentSelection = useRef(selection);
  useLayoutEffect(() => { currentSelection.current = selection; }, [selection]);
  const [hovered, setHovered] = useState<PreviewSelection>();
  const [selectionNotice, setSelectionNotice] = useState("");
  const [selectionScroll, setSelectionScroll] = useState<number>();
  const [selectionPending, setSelectionPending] = useState(false);
  const [templatesHost, setTemplatesHost] = useState<HTMLDivElement | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateDraft, setTemplateDraft] = useState<{ files: WebsiteFile[]; section: string }>();
  const [generatedPreview, setGeneratedPreview] = useState<{ siteKey: string; revision: number; files: WebsiteFile[] }>();
  const [comparisonId, setComparisonId] = useState<string>();
  const freshBuild = useRef<WebsiteFile[] | undefined>(undefined);
  const [verification, setVerification] = useState<Verification & {
    files: WebsiteFile[]; revision: number; start?: number; elapsedMs?: number;
  }>();
  const [previewReady, setPreviewReady] = useState(false);
  const [health, setHealth] = useState<{ files: WebsiteFile[]; revision: number; report: PreviewReport }>();
  const [previewLoadFailed, setPreviewLoadFailed] = useState(false);
  const [textEditor, setTextEditor] = useState<{ base?: WebsiteFile[]; path: string; caret?: PreviewCaret; ready: boolean }>();
  const [textCommand, setTextCommand] = useState<{ command: TextControl; id: number }>();
  type VisualEdit = { before?: WebsiteFile[]; after: WebsiteFile[]; scroll: number; version?: string; nextVersion?: string };
  const [edits, setEdits] = useState<{ past: VisualEdit[]; future: VisualEdit[] }>({ past: [], future: [] });
  const selectionUndo = edits.past.at(-1);
  function setSelectionUndo(entry?: VisualEdit) {
    setEdits(previous => ({ past: entry ? [...previous.past.slice(-11), entry] : [], future: [] }));
  }
  const field = useRef<HTMLTextAreaElement>(null);
  const smartTrigger = useRef<HTMLButtonElement | null>(null);
  const assistantReplyTimer = useRef<number | undefined>(undefined);
  const previewReviewRequest = useRef<AbortController | null>(null);
  const moreTools = useRef<HTMLDivElement>(null);
  const moreTrigger = useRef<HTMLButtonElement>(null);
  const composerPlatforms = useRef<HTMLDetailsElement>(null);
  const composerPlanning = useRef<HTMLDetailsElement>(null);
  const editorHeader = useRef<HTMLElement>(null);
  const toolDialog = useRef<HTMLDialogElement>(null);
  const returningFromSettings = useRef(false);
  const viewport = useRef<HTMLDivElement>(null);
  const nativePreview = useRef<HTMLDivElement>(null);
  const workspaceToolbar = useRef<HTMLDivElement>(null);
  const checklist = useRef<HTMLDetailsElement>(null);
  const openedFromMore = useRef<HTMLDetailsElement | null>(null);
  const reviewShortcut = useRef<HTMLButtonElement>(null);
  const selectionRequest = useRef<AbortController | null>(null);
  const actionAfterEdit = useRef<ElementAction | undefined>(undefined);
  const legacyDraft = `usebydev.project-composer.${id}`;
  const draftKey = draftOwner && projectStorageKey ? projectStorageKey+".draft."+id : legacyDraft;
  const modeKey = "usebydev.mode." + draftKey;
  const recoveryKey = "usebydev.interrupted." + draftKey;
  const visibleMessage = joinDictation(message, speech);
  const overLimit = visibleMessage.length > briefLimit;
  const platforms = project ? projectPlatforms(project) : [];
  const platformNames = platforms.map(({ name }) => name);
  const builder = useBuilder(draftOwner, id, [
    selectedPhoto?.id, intent, speech, codeDirty, Boolean(textEditor), selectionPending, templatesOpen,
    previewReviewMode, smartOpen, dictating, importingFiles, project?.planMode,
    project?.target, project?.targets, project?.workspace?.turns.length,
  ]);
  const activeWorkspace = loadedId === id ? project?.workspace : undefined;
  const initial = useInitialBuild(draftOwner, id);
  const busy = builder.pending || initial.running;
  const sendingDraft = builder.pending && !lastRequest?.base && !typingNext && visibleMessage.trim() === builder.activity?.prompt;
  const inputValue = sendingDraft ? "" : visibleMessage;
  useLayoutEffect(() => {
    const input = field.current;
    if (!input || CSS.supports("field-sizing", "content")) return;
    // Older engines need an explicit height when text wraps or the split pane resizes.
    function fit() {
      if (!input) return;
      input.style.height = "auto";
      input.style.height = input.scrollHeight + "px";
    }
    fit();
    let width = input.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === input.clientWidth) return;
      width = input.clientWidth;
      fit();
    });
    observer.observe(input);
    return () => observer.disconnect();
  }, [inputValue, loadedId]);
  useLayoutEffect(() => {
    const input = field.current;
    if (input && speech) input.scrollTop = input.scrollHeight;
  }, [speech]);
  const editEpoch = useRef(0);
  useLayoutEffect(() => {
    // Invalidate an in-flight version check if the user changes context.
    return () => { editEpoch.current++; };
  }, [id, draftOwner, activeWorkspace, builder.pending, initial.running, selectionPending, codeDirty, textEditor, storageWarning, intent, selectedPhoto, smartOpen, previewReviewMode]);
  const steps = activeWorkspace ? workspaceSteps(activeWorkspace) : [];
  const completed = steps.filter(step => activeWorkspace?.completedSteps?.includes(step));
  const lastTurn = activeWorkspace?.turns.at(-1);
  const lastReply = lastTurn && !isPlanTurn(lastTurn) ? lastTurn : undefined;
  const choosingIssue = Boolean(lastReply && !lastReply.previewSteps && asksAboutProjectIssue(lastReply.question));
  const clarifyingColors = Boolean(lastReply && !lastReply.previewSteps && asksAboutProjectColors(lastReply.question));
  const waitingForIssueDetails = Boolean(lastReply?.issue && !lastReply.readyForPlan);
  const lastPlanOrRequest = activeWorkspace?.turns.findLast((turn) => isPlanTurn(turn) || turn.readyForPlan);
  const awaitingDetails = choosingIssue || clarifyingColors || waitingForIssueDetails;
  const pending = !awaitingDetails && lastPlanOrRequest && !isPlanTurn(lastPlanOrRequest) && !asksAboutProjectIssue(lastPlanOrRequest.question)
    && !asksAboutProjectColors(lastPlanOrRequest.question) ? lastPlanOrRequest : undefined;
  const { scope: noticeScope } = useNotificationIdentity();
  const appearanceSettings = useAppearance();
  const { appearance } = appearanceSettings;
  const { preferences, changePreference, playReplySound } = useProjectChatPreferences();
  const site = loadedId === id && project?.workspace ? siteContent(project.name, project.workspace.plan) : undefined;
  const awaitingBuild = loadedId === id && !!project?.awaitingBuild && !project.websiteCode;
  useEffect(() => {
    if (!awaitingBuild) return;
    function refreshBuild() {
      const stored = loadProjects();
      const latest = stored.projects.find(item => item.id === id);
      if (!latest?.workspace || !latest.websiteCode || latest.awaitingBuild) return;
      freshBuild.current = latest.websiteCode;
      setProject(latest);
      setStorageWarning(stored.persisted ? "" : "Download your project to keep a copy. Local storage is full.");
      setSelectionUndo(undefined);
      setPreviewLoadFailed(false);
      document.title = latest.name + " · UseByDev";
    }
    refreshBuild();
    window.addEventListener("storage", refreshBuild);
    return () => window.removeEventListener("storage", refreshBuild);
  }, [awaitingBuild, initial.running, id, loadProjects]);
  const siteKey = site && !awaitingBuild ? JSON.stringify(site) : undefined;
  const hasSavedWebsite = Boolean(project?.websiteCode);
  const changeTemplatesVisibility = useCallback((open: boolean) => {
    setTemplatesOpen(open);
    if (!open) setTemplateDraft(undefined);
  }, []);

  const generatePreviewFiles = useEffectEvent(async (signal: AbortSignal) => {
    if (!site) throw new Error("The website preview is unavailable.");
    return loadWebsiteFiles(site, nativePreview.current?.querySelector("article.project-demo-site") ?? null, signal);
  });

  const refreshProjectSettings = useEffectEvent(() => {
    const saved = loadProjects().projects.find((entry) => entry.id === id);
    if (!saved) return;
    const { name, knowledge, skills, planMode, repository, target, targets, stackPreferences, deploymentTarget } = saved;
    setProject((current) => current?.id === id && (current.name !== name || current.planMode !== planMode || current.repository !== repository
      || current.deploymentTarget !== deploymentTarget
      || JSON.stringify(current.stackPreferences) !== JSON.stringify(stackPreferences)
      || current.target !== target || current.targets?.join() !== targets?.join()
      || JSON.stringify(current.knowledge) !== JSON.stringify(knowledge) || JSON.stringify(current.skills) !== JSON.stringify(skills))
      ? { ...current, name, knowledge, skills, planMode, repository, target, targets, stackPreferences, deploymentTarget }
      : current);
  });

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key === projectStorageKey || event.key === null) refreshProjectSettings();
    }
    window.addEventListener("storage", handleStorage);
    function onRepositoryChange() { refreshProjectSettings(); }
    window.addEventListener(repositoryChanged, onRepositoryChange);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(repositoryChanged, onRepositoryChange);
    };
  }, []);

  useEffect(() => {
    if (!tool) refreshProjectSettings();
  }, [tool]);

  const syncWorkspaceSettingsHistory = useEffectEvent(() => {
    returningFromSettings.current = false;
    const remembered = workspaceSettingsEntry(id);
    if (remembered) {
      if (tool !== remembered.page) switchPanel(() => {
        const entry = workspaceSettingsEntry(id);
        if (entry) {
          setStartAddingSettingsItem(entry.addItem);
          setTool(entry.page);
        }
      });
    } else if (isWorkspaceSettingsTool(tool)) {
      dismissWorkspaceSettings();
    }
  });

  useEffect(() => {
    const stored = loadProjects();
    const openedProject = stored.projects.find((project) => project.id === id);
    let restored: Intent = "build";
    try { restored = readMode(localStorage.getItem(modeKey)) ?? "build"; } catch { /* Storage is optional. */ }
    setIntent(restored);
    setToolsOpen(false);
    setLastRequest(undefined);
    try { setInterrupted(readInterrupted(sessionStorage.getItem(recoveryKey))); }
    catch { setInterrupted(undefined); }
    setReference(undefined);
    setSavedView(undefined);
    closeMedia();
    setStoreOpen(false);
    setReplaceRequest(undefined);
    setProject(openedProject && ensureProjectWorkspace(openedProject, undefined, undefined, projectStorageKey));
    setSmartOpen(false);
    setReadingTurn(undefined);
    setPreviewReviewMode(false);
    setPreviewReview(undefined);
    setImportingFiles(false);
    const openChat = new URLSearchParams(window.location.search).get("view") === "chat";
    setWideChat(false);
    setWritingExpanded(false);
    setMenuAnchor(undefined);
    setComparisonId(undefined);
    setWorkspaceView(openChat || openedProject?.awaitingBuild || openedProject?.workspace?.generatedVersion
      ? "chat" : "activity");
    if (openedProject?.awaitingBuild) setPane("preview");
    else if (openChat) setPane("chat");
    setCodeOpen(false);
    setCodeVisited(false);
    setCodeDirty(false);
    const entry = workspaceSettingsEntry(id);
    setStartAddingSettingsItem(entry?.addItem ?? false);
    setTool(entry?.page);
    returningFromSettings.current = false;
    setHeaderAnchor(undefined);
    setSection("");
    setSelecting(false);
    setSelection(undefined);
    setHovered(undefined);
    setSelectionNotice("");
    setSelectionPending(false);
    setTemplateDraft(undefined);
    setGeneratedPreview(undefined);
    setPreviewReady(false);
    setPreviewLoadFailed(false);
    setTextEditor(undefined);
    setTextCommand(undefined);
    actionAfterEdit.current = undefined;
    setSelectionUndo(undefined);
    setSelectionScroll(undefined);
    setStorageWarning(stored.persisted ? "" : "Project changes are saved for this visit only.");
    try {
      setMessage(localStorage.getItem(draftKey) ?? "");
    } catch {
      setMessage("");
    }
    setLoadedId(id);
    return () => {
      window.clearTimeout(assistantReplyTimer.current);
      previewReviewRequest.current?.abort();
      previewReviewRequest.current = null;
      selectionRequest.current?.abort();
      selectionRequest.current = null;
    };
  }, [draftKey, id, modeKey, recoveryKey]);

  useEffect(() => {
    const onPopState = () => syncWorkspaceSettingsHistory();
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    function dismissComposerMenus(event: Event) {
      const path = event.composedPath();
      if (moreTools.current && !path.includes(moreTools.current)) setToolsOpen(false);
      for (const menu of [checklist.current, composerPlatforms.current, composerPlanning.current]) {
        if (menu?.open && !path.includes(menu)) menu.open = false;
      }
    }

    function fitOpenMenus() {
      for (const menu of [checklist.current, composerPlatforms.current]) {
        if (menu?.open) fitComposerMenu(menu);
      }
    }
    window.addEventListener("resize", fitOpenMenus);
    document.addEventListener("pointerdown", dismissComposerMenus);
    document.addEventListener("focusin", dismissComposerMenus);
    return () => {
      window.removeEventListener("resize", fitOpenMenus);
      document.removeEventListener("pointerdown", dismissComposerMenus);
      document.removeEventListener("focusin", dismissComposerMenus);
    };
  }, []);

  useEffect(() => {
    if (loadedId !== id) return;
    try {
      if (message) localStorage.setItem(draftKey, message);
      else localStorage.removeItem(draftKey);
      window.dispatchEvent(new Event("usebydev:backup-request"));
    } catch {
      // Keep the message editable if browser storage is unavailable.
    }
  }, [draftKey, id, loadedId, message]);

  useEffect(() => {
    if (!siteKey || hasSavedWebsite || (generatedPreview?.siteKey === siteKey && generatedPreview.revision === previewRevision)) return;
    const request = new AbortController();
    generatePreviewFiles(request.signal).then((files) => {
      if (!request.signal.aborted) {
        setGeneratedPreview({ siteKey, revision: previewRevision, files });
        setPreviewLoadFailed(false);
      }
    }).catch(() => {
      if (!request.signal.aborted) setPreviewLoadFailed(true);
    });
    return () => request.abort();
  }, [siteKey, hasSavedWebsite, generatedPreview?.siteKey, generatedPreview?.revision, previewRevision]);

  if (!site || !project?.workspace) {
    return <main className="project-missing" data-page-reload-pending={loadedId !== id || undefined}>
      <Link className="secondary" href="/build"><ArrowLeft size={16} aria-hidden="true" /> Back to Build</Link>
      <h1>{loadedId !== id ? "Opening project…" : "Project unavailable"}</h1>
      {loadedId === id && <p>Open a saved project from the browser where you created it.</p>}
    </main>;
  }

  function closeTools() {
    setToolsOpen(false);
    moreTrigger.current?.focus({ preventScroll: true });
  }

  function openMicrophoneSettings() {
    closeTools();
    const menu = field.current?.form?.querySelector<HTMLDetailsElement>(".mic-settings");
    if (!menu) return;
    menu.open = true;
    menu.querySelector<HTMLElement>(".mic-panel")?.focus({ preventScroll: true });
  }

  function rememberIntent(next: Intent) {
    setIntent(next);
    try { localStorage.setItem(modeKey, next); } catch { /* Keep this choice in memory. */ }
  }

  function chooseIntent(next: Intent) {
    rememberIntent(next);
    setWorkspaceView("chat");
    setReplaceRequest(undefined);
    builder.setNote("");
    setStatus("");
    field.current?.focus({ preventScroll: true });
  }

  function clearInterruption() {
    try { sessionStorage.removeItem(recoveryKey); } catch { /* Storage is optional. */ }
    setInterrupted(undefined);
  }

  const workspace = project.workspace;
  const firstJob = awaitingBuild && initial.job ? {
    stage: initial.job.stage, size: initial.job.size, mode: "build" as const, startedAt: initial.job.startedAt, elapsedMs: initial.job.elapsedMs,
    saving: "saving" in initial.job && initial.job.saving,
  } : undefined;
  const working = builder.pending ? builder.activity : firstJob;
  const composerIntent = builder.pending && lastRequest?.mode === "build" ? "build" : intent;
  const previewFiles = awaitingBuild ? undefined : project.websiteCode ?? generatedPreview?.files;
  function retryBuild(selected?: DemoTurn) {
    if (initial.running || !awaitingBuild) return;
    const draft = currentProject();
    if (draft.awaitingBuild && !draft.websiteCode) {
      // A retry from the chat keeps progress and Stop in view.
      setWorkspaceView("chat");
      setReference(undefined);
      if (selected && JSON.stringify(selected) !== JSON.stringify(draft.workspace.plan)) {
        const revised = { ...draft, prompt: selected.brief, workspace: { ...draft.workspace, plan: selected } };
        updateProject(revised);
        startInitialBuild(projectStore, revised, selectedPhoto?.src);
      } else {
        startInitialBuild(projectStore, draft, selectedPhoto?.src);
      }
    }
  }
  const showFallback = !previewFiles && previewLoadFailed;
  const mediaBlocked = !previewFiles || busy || importingFiles || !!textEditor || codeDirty || selectionPending || templatesOpen || dictating;
  const canRestoreEdit = !media && !mediaBlocked;
  const canUndoSelection = canRestoreEdit && Boolean(selectionUndo);
  const canRedoSelection = canRestoreEdit && edits.future.length > 0;
  const codeActive = codeOpen && pane === "preview";
  const sidebarOpen = tool === "projects";
  const headerTool = tool === "domains" ? "storage" : tool;
  const sections = siteSections(site);
  const previewPath = `/projects/${encodeURIComponent(project.id)}/preview${section ? `#${section}` : ""}`;
  const selectedTargets = project.targets ?? [project.target];
  const shortTargets = platforms.map(({ id }) => ({ web: "Web", native: "Native", ios: "iOS", android: "Android", desktop: "Desktop" })[id]);
  const targetSummary = shortTargets.length > 2 ? shortTargets[0] + " +" + (shortTargets.length - 1) : shortTargets.join(" + ");
  const primaryPlatform = platforms.find(({ id }) => id === project.target) ?? platforms[0];
  const activePlan = planOptions.find(({ id }) => id === project.planMode);
  const failedRequest = lastRequest && builder.interrupted && builder.note && !busy &&
    !smartOpen && !previewReviewMode && !replaceRequest ? lastRequest : undefined;
  const restoreCount = project.checkpoints?.length ?? 0;
  const nextStep = steps.find((step) => !completed.includes(step));
  const lastDraft = workspace.turns.findLast(turn => isPlanTurn(turn) || turn.generatedSite);
  const latest = lastDraft && isPlanTurn(lastDraft) ? lastDraft : undefined;
  const pendingPlan = Boolean(latest && (latest.brief !== workspace.plan.brief || latest.question !== workspace.plan.question || latest.revision !== workspace.plan.revision));
  const latestPreviewChange = workspace.turns.findLast((turn) => !isPlanTurn(turn) && turn.previewChanged);

  const liveReport = health?.files === previewFiles && health?.revision === previewRevision ? health.report : undefined;
  const auditState = verification?.files === previewFiles && verification?.revision === previewRevision ? verification : undefined;
  const checks = previewState(liveReport, auditState, previewReady, previewLoadFailed);
  const report = checks.waiting || checks.failed ? undefined : checks.report;
  const needsAttention = Boolean(previewFiles && (checks.failed || checks.warning));
  const isBuilding = builder.pending && (working?.mode === "project" || working?.mode === "build");
  const lastBuild = workspace.turns.findLast(turn => turn.buildMs !== undefined || !isPlanTurn(turn) && turn.generatedSite);
  const lastEdit = lastDraft && !isPlanTurn(lastDraft) && lastDraft.generatedSite && !lastDraft.undone ? lastDraft : undefined;
  const previousEdit = lastEdit?.beforeId ? project.checkpoints?.find(point => point.id === lastEdit.beforeId) : undefined;
  const editable = lastEdit && lastEdit.fileVersion && lastEdit.fileVersion === workspace.generatedVersion;

  const compare = editable && previousEdit?.websiteCode && project.websiteCode
    ? () => setComparisonId(previousEdit.id) : undefined;
  const preventUndo = mediaDirty || busy || codeDirty || !!textEditor || selectionPending || !!storageWarning;
  const previewFeedback = previewFiles && preferences.showChecks &&
    <PreviewChecks state={checks} ms={lastBuild && !isPlanTurn(lastBuild) && lastBuild.undone ? undefined : lastBuild?.buildMs}
      timing={auditState} changedFiles={lastEdit?.changedFiles}
      retry={!textEditor && !selectionPending && !codeDirty ? retryPreview : undefined}
      onFix={draftOwner && !busy && !dictating && !codeDirty && !textEditor ? prompt => {
        setWorkspaceView("chat");
        insertRequest(prompt);
      } : undefined} />;

  async function undoLatestEdit() {
    const stale = "This version changed. Review the latest files in history before restoring.";
    if (!lastEdit || !previousEdit || !editable || !project?.websiteCode || !previousEdit.websiteCode ||
        builder.pending || initial.running || selectionPending || textEditor || codeDirty || storageWarning) return stale;
    const epoch = ++editEpoch.current;
    const version = await websiteVersion(project.websiteCode);
    if (epoch !== editEpoch.current) return stale;
    const saved = loadProjects();
    const current = saved.projects.find(item => item.id === project.id);
    const point = current?.checkpoints?.find(entry => entry.id === previousEdit.id);
    if (!saved.persisted || !point?.websiteCode || !current?.workspace || current.trashed || current.prompt !== project.prompt ||
        version !== lastEdit.fileVersion || current.workspace.generatedVersion !== version ||
        JSON.stringify(current.workspace) !== JSON.stringify(workspace) ||
        !sameWebsiteFiles(project.websiteCode, current.websiteCode) ||
        !sameWebsiteFiles(previousEdit.websiteCode, point.websiteCode)) return stale;
    const copy = createCheckpoint({ ...current, workspace: current.workspace }, "before-restore");
    const restored = { ...current.workspace, plan: point.workspace.plan, generatedVersion: point.workspace.generatedVersion,
      completedSteps: point.workspace.completedSteps,
      turns: current.workspace.turns.map(turn => !isPlanTurn(turn) && turn.beforeId === point.id
        ? { ...turn, undone: true, previewChanged: false } : turn) };
    setComparisonId(undefined);
    const written = updateProject({ ...current, workspace: restored, prompt: point.prompt, websiteCode: point.websiteCode,
      checkpoints: [copy, ...(current.checkpoints ?? [])] });
    stopSelecting();
    setSelectionUndo(undefined);
    setPreviewReady(false);
    setPreviewLoadFailed(false);
    setStatus(written ? "Edit undone. You can recover it from history." : "Undo is only available in this tab. Save a backup.");
    field.current?.focus({ preventScroll: true });
    return "";
  }
  function persistProject(updated: Project, changeMemory = false) {
    const saved = saveProject(updated, { changeMemory });
    setStorageWarning(saved.persisted ? "" : "Project changes are saved for this visit only.");
    return saved.persisted;
  }

  function updateProject(updated: Project, changeMemory = false) {
    const persisted = persistProject(updated, changeMemory);
    setProject((previous) => {
      if (previous?.id !== updated.id || !sameWebsiteFiles(previous.websiteCode, updated.websiteCode)) return updated;
      // The preview builds a new document whenever the website file array changes.
      return { ...updated, websiteCode: previous.websiteCode };
    });
    return persisted;
  }

  function currentProject(): WorkspaceProject {
    const stored = loadProjects().projects.find((item) => item.id === id);
    return stored?.workspace ? { ...stored, workspace: stored.workspace } : { ...project, ...stored, workspace };
  }

  function updateWorkspace(change: (current: WorkspaceProject) => ProjectWorkspace, entry?: { kind: "chat" } | { kind: "build"; prompt: string }) {
    const current = currentProject();
    const updated = { ...current, workspace: change(current) };
    if (entry) {
      let checkpoints = current.checkpoints ?? [createCheckpoint(current, "initial")];
      if (entry.kind === "build") {
        updated.prompt = entry.prompt;
        const previous = checkpoints[0];
        if (previous?.prompt !== current.prompt || JSON.stringify(previous.workspace) !== JSON.stringify(current.workspace)) {
          checkpoints = [createCheckpoint(current, "before-build"), ...checkpoints];
        }
      }
      updated.checkpoints = [createCheckpoint(updated, entry.kind), ...checkpoints];
    }
    updateProject(updated);
  }

  function draftTurn(current: WorkspaceProject, question: string, brief: string, revision = 0) {
    const notes = activeKnowledgeNotes(projectStorageKey, current.knowledge);
    return makeDemoTurn(question, brief, projectPlatforms(current).map(({ name }) => name), current.planMode === "quick", {
      revision, notes, skillInstructions: activeSkillInstructions(current.skills),
      deploymentTarget: projectDeployment(current, projectStorageKey), stackPreferences: current.stackPreferences,
    });
  }

  function syncBuildSettings(saved: Project) {
    const { target, targets, stackPreferences, deploymentTarget } = saved;
    setProject(previous => previous?.id === saved.id ? { ...previous, target, targets, stackPreferences, deploymentTarget } : previous);
  }

  function changePlatforms(target: Target, primary: boolean) {
    if (!project) return;
    const selected = project.targets ?? [project.target];
    const next = primary && selected.includes(target) ? selected : toggleTargetSelection(selected, target);
    const nextPrimary = primary ? target : next.includes(project.target) ? project.target : next[0] ?? project.target;
    try {
      syncBuildSettings(saveBuildSettings(id, {
        platforms: { target: nextPrimary, targets: next }, previous: selectionVersion(project),
      }));
      setStatus("Project versions updated.");
    } catch {
      setStatus("Couldn’t save the platform selection. Check the project and retry.");
    }
  }

  function changeTarget(target: Target) {
    changePlatforms(target, false);
  }

  function improvePlan() {
    updateWorkspace((current) => {
      const { workspace } = current;
      const latestPlan = workspace.turns.findLast(isPlanTurn);
      const plan = latestPlan ?? workspace.plan;
      const revised = draftTurn(current, plan.question, plan.brief, plan.revision + 1);
      const turns = latestPlan ? workspace.turns.map((turn) => turn === latestPlan ? revised : turn) : [...workspace.turns, revised];
      return { ...workspace, turns };
    }, { kind: "chat" });
    setWorkspaceView("chat");
    playReplySound();
  }

  function closeSmartAssistant() {
    setSmartOpen(false);
    smartTrigger.current?.focus({ preventScroll: true });
  }

  function toggleSmartAssistant(event: MouseEvent<HTMLButtonElement>) {
    if (previewReviewRequest.current) return;
    if (smartOpen) {
      setSmartOpen(false);
      return;
    }
    smartTrigger.current = event.currentTarget;
    setPreviewReviewMode(false);
    setSmartOpen(true);
    setWorkspaceView("chat");
    field.current?.focus({ preventScroll: true });
  }

  async function askProject(question: string, mode: "project" | "plan" | "build" | "ask", base?: DemoTurn, confirmed = false, target?: PreviewSelection) {
    if (builder.pending || initial.running || previewReviewRequest.current || !draftOwner) return;
    if (mediaDirty || codeDirty || textEditor || selectionRequest.current || templatesOpen) {
      builder.setNote("Save or close the open edit before asking AI to change your project.");
      return;
    }
    const current = currentProject();
    const submittedRevision = draftRevision.current;
    setTypingNext(false);
    setLastRequest(undefined);
    setStatus("");
    setWorkspaceView("chat");
    const unchanged = () => {
      const stored = loadProjects().projects.find(item => item.id === current.id);
      return stored && !stored.trashed && sameWebsiteFiles(stored.websiteCode, current.websiteCode) &&
        JSON.stringify(stored.workspace ?? workspace) === JSON.stringify(current.workspace) &&
        stored.prompt === current.prompt && stored.target === current.target;
    };
    if (!unchanged() || !sameWebsiteFiles(project?.websiteCode, current.websiteCode)
        || JSON.stringify(workspace) !== JSON.stringify(current.workspace)) {
      builder.setNote("This project changed. Reload it before sending.");
      return;
    }
    if (awaitingBuild && mode === "build") {
      if (!message) rememberIntent("build");
      retryBuild(base);
      return;
    }
    field.current?.focus({ preventScroll: true });
    const epoch = ++editEpoch.current;
    const source = await generatedSource(current.websiteCode, current.workspace.generatedVersion);
    if (epoch !== editEpoch.current || !unchanged()) return;
    const protectedPage = source && protectPhotos(source);
    const previous = protectedPage?.previous;
    const custom = current.websiteCode && !previous;
    if (custom && mode === "build" && !confirmed) {
      setReplaceRequest({question, base, files:current.websiteCode});
      return;
    }
    if (mode === "build") {
      setCodeOpen(false);
      setPane("chat");
    }
    const plan = base ?? current.workspace.plan;
    const requestMode = custom && mode === "project" ? "plan" : mode === "build" && previous ? "project" : mode;
    const recovery = { prompt: question.slice(0,4000), mode: requestMode === "project" ? "build" : requestMode,
      photo: !!selectedPhoto, selection: !!target };
    try { sessionStorage.setItem(recoveryKey, JSON.stringify(recovery)); } catch { /* Keep the local draft. */ }
    setInterrupted(undefined);
    setLastRequest({ question, mode, base, target });
    // Keep the selector out of the user’s message and reuse the original target on retry.
    const context = target ? "Selected preview element " +
      JSON.stringify({ tag: target.tag, label: target.label, path: target.path }) + "\n" : "";
    await builder.send({
      mode: requestMode,
      approvedSteps: mode === "build" ? base?.sections.find(section => section.title === "Build order")?.items : undefined,
      prompt: question.slice(0,4000), brief: (context + plan.brief).slice(0,4000),
      history: recentChat(current.workspace.turns), reference: selectedPhoto?.src,
      originalRequest: originalRequest(current.workspace.turns),
      platforms: current.targets ?? [current.target], detail: current.planMode, previous,
    }, async (result, valid, timing) => {
      if(result.files && protectedPage){
        result.files = protectedPage.restore(result.files);
        if(!result.files) {
          if(valid()) builder.setNote("This change would replace a saved photo. Your project is unchanged. Select the image to edit it directly.");
          return;
        }
      }
      const version = result.files && await websiteVersion(result.files);
      if (!valid()) return;
      if (!unchanged() || selectionRequest.current) {
        builder.setNote("The project changed while AI was working. Send again to use the latest version.");
        return;
      }
      const next = currentProject();
      const reply: ChatReply = { question, aiAnswer:true, reply: result.message, createdAt: new Date().toISOString() };
      const turns = next.workspace.turns;
      const revised = buildPlan(result, base?.question ?? question, plan);
      if (result.files && version && sameWebsiteFiles(next.websiteCode, result.files)) {
        clearInterruption();
        setLastRequest(undefined);
        builder.setNote("The files are unchanged. Try describing the change in more detail.");
        return;
      }
      if (result.files && version) {
        const before = { ...createCheckpoint(next, "before-build"), websiteCode: next.websiteCode ?? null };
        const updated: ProjectWorkspace = {
          ...next.workspace, plan: revised, generatedVersion: version,
          turns: [...turns, { ...reply, beforeId: before.id, fileVersion: version, buildMs: elapsed(timing), changedFiles: result.files.filter(f=>!sameWebsiteFiles([f],next.websiteCode?.filter(file=>file.path===f.path))).map(f=>f.path), previewChanged: true, generatedSite: true, previewSteps: result.steps }],
        };
        const steps = workspaceSteps(updated);
        updated.completedSteps = updated.completedSteps?.filter(step => steps.includes(step));
        freshBuild.current = result.files;
        updateProject({ ...next, awaitingBuild: undefined, prompt: result.brief, websiteCode: result.files, workspace: updated,
          checkpoints: [before, ...(next.checkpoints ?? [])] });
        if (mode === "build" && !message && draftRevision.current === submittedRevision) rememberIntent("build");
        setPreviewReady(false);
        setSelectionUndo(undefined);
        if (currentSelection.current === target) stopSelecting();
        setPreviewLoadFailed(false);
        setCodeOpen(false);

      } else {
        const turn = result.kind === "reply" ? reply : revised;
        updateWorkspace(({ workspace: w }) => ({ ...w,
          turns: mode === "plan" && base
            ? w.turns.map((item,index) => index === workspace.turns.indexOf(base) ? turn : item)
            : [...w.turns, turn],
        }), { kind: "chat" });
        if (custom && result.kind === "plan") builder.setNote("Review the plan and choose Build to replace this preview.");
      }
      clearInterruption();
      setLastRequest(undefined);
      setReference(current => current === reference ? undefined : current);
      if (!base && draftRevision.current === submittedRevision && message.trim() === question) {
        setWritingExpanded(false);
        setMessage(current => current.trim() === question ? "" : current);
      }
      setStatus("");
      playReplySound();
    });
  }

  function sendMessage() {
    const question = message.trim();
    if (busy || importingFiles || previewReviewRequest.current || overLimit) return;
    if (dictating) return dictation.send();
    if (!question) return;
    if (previewReviewMode) {
      void reviewWebsitePreview(question);
      return;
    }
    if (draftOwner && !smartOpen) {
      setWorkspaceView("chat");
      void askProject(question, intent==="build" ? "project" : intent, undefined, false, selection);
      return;
    }
    if (smartOpen) {
      const issueId = choosingIssue ? "other" : clarifyingColors ? "colors" : waitingForIssueDetails ? lastReply?.issue : undefined;
      const issue = projectIssues.find((option) => option.id === issueId);
      const review = reviewProjectRequest(question, platformNames.join(", "), { brief: workspace.plan.brief, steps, completedSteps: completed, issue });
      const readyForPlan = review.preview.length > 0;
      const continuingIssue = issue && (readyForPlan || review.reply === issue.followUp);
      const turn: ChatReply = {
        question,
        reply: review.reply ?? "I can turn this request into a build plan.",
        createdAt: new Date().toISOString(),
        readyForPlan,
        issue: asksAboutProjectColors(question) ? projectColorIssue.id : continuingIssue ? issue.id : undefined,
      };
      updateWorkspace(({ workspace }) => ({ ...workspace, turns: [...workspace.turns, turn] }), { kind: "chat" });
      // Save the exchange before showing the brief reading state so navigation keeps the reply.
      setReadingTurn(turn);
      window.clearTimeout(assistantReplyTimer.current);
      assistantReplyTimer.current = window.setTimeout(() => {
        setReadingTurn(undefined);
        playReplySound();
      }, 450);
    } else {
      updateWorkspace((current) => {
        const { workspace } = current;
        const latestPlan = workspace.turns.findLast(isPlanTurn) ?? workspace.plan;
        const brief = `${latestPlan.brief}\n${question}`.slice(-4000);
        return { ...workspace, turns: [...workspace.turns, draftTurn(current, question, brief)] };
      }, { kind: "chat" });
      playReplySound();
    }
    setWorkspaceView("chat");
    setMessage("");
    setStatus("");
  }

  function draftAssistantRequest() {
    if (!pending || pending === readingTurn || dictating || importingFiles || previewReviewRequest.current) return;
    const issue = projectIssues.find(({ id }) => id === pending.issue);
    const review = reviewProjectRequest(pending.question, platformNames.join(", "), { brief: workspace.plan.brief, steps, completedSteps: completed, issue });
    if (!review.preview.length) return;
    updateWorkspace((current) => {
      const { workspace } = current;
      const request = workspace.turns.findLast((turn) => isPlanTurn(turn) || turn.readyForPlan);
      if (!request || isPlanTurn(request) || request.createdAt !== pending.createdAt || request.question !== pending.question) return workspace;
      const latestPlan = workspace.turns.findLast(isPlanTurn) ?? workspace.plan;
      const prompt = review.preview.join("\n\n");
      const brief = `${latestPlan.brief}\n${prompt}`.slice(-4000);
      const plan = { ...draftTurn(current, request.question, brief), createdAt: request.createdAt };
      return { ...workspace, turns: workspace.turns.map((turn) => turn === request ? plan : turn) };
    }, { kind: "chat" });
    playReplySound();
  }

  function answerProjectIssue(answer: ProjectIssue) {
    if (dictating || importingFiles || previewReviewRequest.current) return;
    const latestTurn = currentProject().workspace.turns.at(-1);
    if (!latestTurn || isPlanTurn(latestTurn) || !asksAboutProjectIssue(latestTurn.question)) return;
    updateWorkspace(({ workspace }) => ({
      ...workspace,
      turns: [...workspace.turns, {
        question: answer.label, reply: answer.followUp, issue: answer.id, createdAt: new Date().toISOString(),
      }],
    }), { kind: "chat" });
    setPreviewReviewMode(false);
    setSmartOpen(true);
    field.current?.focus({ preventScroll: true });
    playReplySound();
  }

  function closePreviewReview() {
    setPreviewReviewMode(false);
    const target = reviewShortcut.current;
    (target?.getClientRects().length ? target : moreTrigger.current)?.focus({ preventScroll: true });
  }

  function togglePreviewReview() {
    if (previewReviewMode) {
      closePreviewReview();
      return;
    }
    if (selecting) stopSelecting();
    setCodeOpen(false);
    setPane("chat");
    setSmartOpen(false);
    setPreviewReviewMode(true);
    field.current?.focus({ preventScroll: true });
  }

  async function reviewWebsitePreview(question: string) {
    if (codeDirty || textEditor || selectionPending) {
      setStatus("Finish the current website edit before checking the preview.");
      return;
    }
    const controller = new AbortController();
    previewReviewRequest.current = controller;
    const steps: string[] = [];
    const turn: ChatReply = { question, reply: "", createdAt: new Date().toISOString() };
    const saveReply = (reply: string, websiteCode?: WebsiteFile[]) => {
      if (previewReviewRequest.current !== controller) return;
      const current = currentProject();
      const workspace = { ...current.workspace, turns: [...current.workspace.turns, {
        ...turn, reply, previewSteps: [...steps], previewChanged: Boolean(websiteCode),
      }] };
      if (websiteCode) {
        const before = { ...createCheckpoint(current, "before-build"), websiteCode: current.websiteCode ?? null };
        updateProject({ ...current, websiteCode, workspace, checkpoints: [before, ...(current.checkpoints ?? [])] });
        setSelectionUndo(undefined);
        setPreviewReady(false);
        setPreviewLoadFailed(false);
      } else updateProject({ ...current, workspace });
      playReplySound();
    };
    setWorkspaceView("chat");
    setMessage("");
    setStatus("");
    setPreviewReview(turn);
    try {
      const request = reviewColorRequest(question);
      if (typeof request === "string") { saveReply(request); return; }
      // Give the mobile preview frame a layout before inspecting its computed colors.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      controller.signal.throwIfAborted();
      const frame = viewport.current?.querySelector<HTMLIFrameElement>('iframe[title="Website preview"][data-inactive="false"]');
      if (!previewFiles || !frame || !previewReady || previewLoadFailed) {
        saveReply("The website preview is still unavailable. Open or refresh the preview and try again.");
        return;
      }
      const original = project.websiteCode;
      const originalPlan = workspace.plan;
      steps.push("Loaded index.html");
      const samples = await inspectPreviewColors(frame, request.target, controller.signal);
      controller.signal.throwIfAborted();
      steps.push("Checked colors in the preview");
      const result = planPreviewColorChange(request, samples);
      if (!result.changes.length) { saveReply(result.reply); return; }
      const { applyPreviewColorChanges } = await import("../website-selection-source");
      controller.signal.throwIfAborted();
      const latest = currentProject();
      if (!frame.isConnected || frame.dataset.inactive !== "false" || !sameWebsiteFiles(latest.websiteCode, original)
        || JSON.stringify(latest.workspace.plan) !== JSON.stringify(originalPlan)) {
        throw new Error("The website changed during the review. Try the request again on the updated preview.");
      }
      const updated = parseWebsiteFiles(applyPreviewColorChanges(previewFiles, result.changes));
      if (!updated) throw new Error("This change would exceed the project’s website file limits.");
      if (sameWebsiteFiles(previewFiles, updated)) { saveReply("The preview already uses that color."); return; }
      steps.push("Applied the color change to index.html");
      saveReply(result.reply, updated);
    } catch (error) {
      saveReply(controller.signal.aborted ? "Preview review stopped." : error instanceof Error ? error.message : "The color change couldn’t be applied.");
    } finally {
      if (previewReviewRequest.current === controller) {
        previewReviewRequest.current = null;
        setPreviewReview(undefined);
      }
    }
  }

  function resetPreview() {
    nativePreview.current?.scrollTo({ top: 0, left: 0 });
    setSection("");
    setSelectionScroll(undefined);
    setSelectionUndo(undefined);
    stopSelecting();
    setPreviewReady(false);
    setPreviewLoadFailed(false);
    setPreviewRevision((previous) => previous + 1);
  }

  function retryPreview() {
    if (textEditor || selectionRequest.current || codeDirty || (!previewLoadFailed && !report?.images)) return;
    setPreviewReady(false);
    setPreviewLoadFailed(false);
    setPreviewRevision(previous => previous + 1);
  }

  function refreshPage() {
    if (storageWarning) return;
    if (codeDirty || textEditor || selectionRequest.current || importingFiles || dictating || previewReviewRequest.current) {
      setStatus("Finish your current edit or operation before refreshing.");
      return;
    }
    try {
      if (message) localStorage.setItem(draftKey, message);
    } catch {
      setStatus("Your draft couldn’t be saved. Copy or send it before refreshing.");
      return;
    }
    window.location.reload();
  }

  function navigatePreview(anchor: string) {
    setSection(anchor);
    setSectionRevision((revision) => revision + 1);
    setSelectionScroll(undefined);
    if (!showFallback) return;
    if (!anchor) nativePreview.current?.scrollTo({ top: 0 });
    else nativePreview.current?.querySelector(`#${anchor}`)?.scrollIntoView({ block: "start" });
  }

  function closeMedia() {
    setMedia(undefined);
    setMediaAction(undefined);
    setMediaDirty(false);
    setMediaPreview(undefined);
  }

  function openMedia(request: MediaRequest) {
    if (mediaBlocked || mediaDirty) return;
    editEpoch.current++;
    setExpanded(false);
    setWideChat(false);
    setCodeOpen(false);
    setPane("chat");
    setSelecting(true);
    setSelectionNotice("");
    if (request.target) pickElement(request.target);
    else setSelection(undefined);
    setMediaPreview(undefined);
    setMedia({ ...request, id: ++mediaId.current });
  }

  function clearSelection() {
    closeMedia();
    actionAfterEdit.current = undefined;
    setHovered(undefined);
    setSelection(undefined);
    setTextEditor(undefined);
    setTextCommand(undefined);
  }

  function stopSelecting() {
    selectionRequest.current?.abort();
    selectionRequest.current = null;
    setSelectionPending(false);
    setSelecting(false);
    setSelectionNotice("");
    clearSelection();
  }

  function pickElement(item: PreviewSelection) {
    setSelection(item);
    setTextCommand(undefined);
    setSelectionNotice("");
  }

  function selectParentElement() {
    if (!selection?.hasParent || selectionRequest.current) return;
    setTextCommand((previous) => ({ command: { kind: "select-parent" }, id: (previous?.id ?? 0) + 1 }));
  }

  function handleFrameSelection(kind: SelectionEvent, item?: PreviewSelection) {
    if (mediaDirty) {
      if (kind === "replace" || kind === "crop") setMediaAction({kind});
      if (kind !== "hover") setPane("chat");
      return;
    }
    if (kind === "exit") stopSelecting();
    else if (kind === "redo" && canRedoSelection) undoSelectionChange(true);
    else if (kind === "undo" && canUndoSelection) undoSelectionChange();
    else if (kind === "hover") setHovered(item);
    else if (item && !selectionRequest.current && !textEditor) {
      if (["img","svg","video"].includes(item.tag) && (kind === "crop" || kind === "replace" || media)) {
        openMedia({ mode: kind === "crop" ? "crop" : "replace", target: item });
        return;
      }
      if (media) closeMedia();
      if (kind === "edit") beginTextEdit(item);
      else pickElement(item);
    }
  }

  function beginTextEdit(target = selection) {
    if (!target?.editable || selectionRequest.current) return;
    pickElement(target);
    if (codeDirty) return;
    setSelectionScroll(target.scroll);
    setTextEditor({ base: project.websiteCode, path: target.path, caret: target.caret, ready: false });
  }

  function cancelTextEdit() {
    actionAfterEdit.current = undefined;
    setTextEditor(undefined);
    setTextCommand(undefined);
    setSelectionNotice("Text edit cancelled.");
  }

  function selectAfterEdit(next: SelectionTarget, base = project.websiteCode) {
    setHovered(undefined);
    setSelection(next.item);
    setSelectionScroll(next.item.scroll);
    setTextCommand(undefined);
    setTextEditor(next.edit && next.item.editable
      ? { base, path: next.item.path, caret: next.item.caret, ready: false }
      : undefined);
  }

  function openSelectedSection(anchor: string) {
    if (textEditor) {
      setTextCommand((previous) => ({ command: { kind: "done", jump: anchor }, id: (previous?.id ?? 0) + 1 }));
    } else {
      clearSelection();
      navigatePreview(anchor);
    }
  }

  async function handleTextEditor(event: TextEditorEvent) {
    if (event.kind === "error") {
      actionAfterEdit.current = undefined;
      setSelectionNotice(event.message);
      setTextEditor((editor) => editor?.ready ? editor : undefined);
      return;
    }
    if (!textEditor) return;
    if (event.kind === "ready") setTextEditor((editor) => editor?.ready ? editor : editor && { ...editor, ready: true });
    else if (event.kind === "cancel") cancelTextEdit();
    else if (event.kind === "done" && textEditor.ready && previewFiles && !selectionRequest.current) {
      const action = actionAfterEdit.current;
      actionAfterEdit.current = undefined;
      const item = selection && event.changed ? { ...selection, label: event.label || selection.label, href: event.href ?? selection.href } : selection;
      const next = event.next ?? (!event.jump && item ? { item, edit: false } : undefined);
      if (!event.changed) {
        if (action === "duplicate") {
          await changeSelection({ kind: "duplicate" }, { ...textEditor, files: previewFiles });
          return;
        }
        if (next) selectAfterEdit(next);
        else clearSelection();
        if (item && action === "copy") void copySelectedElement(item, previewFiles);
        if (item && action === "todo") addSelectionToDo(item);
        if (item && action === "chat") addSelectionToChat(item);
        if (event.jump) navigatePreview(event.jump);
      } else {
        const after = action && item ? { action, item } : undefined;
        const saved = await changeSelection({ kind: "rich-text", markup: event.markup, href: event.href }, { ...textEditor, files: previewFiles, next, after });
        if (saved && event.jump) navigatePreview(event.jump);
      }
    }
  }

  function queueSelectionAction(action: ElementAction) {
    if (!textEditor?.ready || actionAfterEdit.current || selectionRequest.current) return false;
    actionAfterEdit.current = action;
    setTextCommand((previous) => ({ command: { kind: "done" }, id: (previous?.id ?? 0) + 1 }));
    return true;
  }

  function addSelectionToChat(item: PreviewSelection) {
    if (previewReviewMode) closePreviewReview();
    if (smartOpen) closeSmartAssistant();
    setSelection(item);
    setWorkspaceView("chat");
    showConversation();
    requestAnimationFrame(() => field.current?.focus({ preventScroll: true }));
  }

  function runSelectionAction(action: "copy" | "todo" | "chat") {
    if (!previewFiles || !selection || selectionRequest.current) return;
    if (textEditor) queueSelectionAction(action);
    else if (action === "copy") void copySelectedElement(selection, previewFiles);
    else if (action === "chat") addSelectionToChat(selection);
    else addSelectionToDo(selection);
  }

  async function applyToolbarChange(change: SelectionChange) {
    return change.kind === "duplicate" && textEditor ? queueSelectionAction("duplicate") : changeSelection(change);
  }

  async function copySelectedElement(item: PreviewSelection, files: WebsiteFile[]) {
    try {
      const { copySelectionMarkup } = await import("../website-selection-source");
      await navigator.clipboard.writeText(copySelectionMarkup(files, item.path));
      setSelectionNotice("Element copied.");
    } catch {
      setSelectionNotice("The element couldn’t be copied. Check clipboard access and try again.");
    }
  }

  function addSelectionToDo(selection: PreviewSelection, current = currentProject()) {
    const item = `Review “${selection.label}”`;
    const additionalSteps = current.workspace.additionalSteps ?? [];
    if (additionalSteps.includes(item)) {
      setSelectionNotice("This element is already on the build checklist.");
      return;
    }
    const saved = updateProject({ ...current, workspace: { ...current.workspace, additionalSteps: [...additionalSteps, item] } });
    setSelectionNotice(saved ? "Added to the build checklist." : "Added to the build checklist for this visit.");
    requestAnimationFrame(() => showComposerMenu(checklist.current));
  }

  async function changeSelection(change: SelectionChange, edit?: {
    files: WebsiteFile[]; base?: WebsiteFile[]; path: string; next?: SelectionTarget; after?: { action: ElementAction; item: PreviewSelection };
  }, mode: "save" | "preview" = "save") {
    if (!previewFiles || (!selection && change.kind !== "add") || codeDirty || selectionRequest.current || (textEditor && !edit)) return false;
    const scroll = selection?.scroll ?? selectionScroll ?? 0;
    const request = new AbortController();
    selectionRequest.current = request;
    setSelectionPending(true);
    setSelectionNotice("");

    try {
      const before = edit ? edit.base : project.websiteCode;
      const { applySelectionChange } = await import("../website-selection-source");
      const files = edit?.files ?? previewFiles;
      if (request.signal.aborted) return false;
      const latest = currentProject();
      if (JSON.stringify(latest.websiteCode) !== JSON.stringify(before)) {
        setProject(latest);
        clearSelection();
        setSelectionNotice("The website changed. Select the element again.");
        return false;
      }

      const path = edit?.path ?? selection?.path;
      const updatedFiles = applySelectionChange(files, path, change);
      const duplicate = edit?.after?.action === "duplicate";
      const updated = parseWebsiteFiles(duplicate ? applySelectionChange(updatedFiles, path, { kind: "duplicate" }) : updatedFiles);
      if (!updated) throw new Error("This change would exceed the project’s website file limits.");
      if (mode === "preview" && change.kind === "add-section") {
        setTemplateDraft({ files: updated, section: change.id });
        return true;
      }
      const auto = await generatedSource(before, latest.workspace.generatedVersion);
       const candidate = auto && updated.length === 2 && "text" in updated[0] && "text" in updated[1]
         ? protectPhotos({ html: updated[0].text, css: updated[1].text }) : undefined;
       const nextVersion = candidate ? await websiteVersion(updated) : undefined;
      const fresh = currentProject();
      if (request.signal.aborted) return false;
      if (!sameWebsiteFiles(fresh.websiteCode,before) || fresh.workspace.generatedVersion !== latest.workspace.generatedVersion) {
        setSelectionNotice("The page changed. Reopen your project before editing again.");
        return false;
      }
      const updatedProject = { ...fresh, websiteCode: updated,
        workspace:nextVersion ? {...fresh.workspace,generatedVersion:nextVersion} : fresh.workspace,
        // One restore point per run of visual changes. Keep per-edit undo separate.
      checkpoints: before && !sameWebsiteFiles(before, selectionUndo?.after) &&
        !sameWebsiteFiles(before, fresh.checkpoints?.[0]?.websiteCode ?? undefined)
        ? [createCheckpoint(fresh,"manual"),...(fresh.checkpoints ?? [])] : fresh.checkpoints };
      const saved = change.kind === "image" ? saveVisualMedia(updatedProject) : updateProject(updatedProject);
      if (change.kind === "image" && !saved) return false;
      setSelectionUndo({ before, after: updated, scroll, version:fresh.workspace.generatedVersion, nextVersion:updatedProject.workspace.generatedVersion });
      if (edit?.next && !duplicate) selectAfterEdit(edit.next, updated);
      else {
        setSelectionScroll(change.kind === "image" && path === "" ? Number.MAX_SAFE_INTEGER : scroll);
        clearSelection();
      }
      if (change.kind === "add-section") navigatePreview(change.id);
      const result = {
        image: "Media saved. Undo is available.",
        remove: "Element deleted.", duplicate: "Element duplicated.", add: "Block added.",
        "add-service": "Service added.", "add-time": "Time slot added.", "add-section": "Section inserted.",
        "rich-text": "Text updated.", style: change.kind === "style" && change.reset ? "Project style restored." : "Style updated.", effect: "Effect applied.",
      }[duplicate ? "duplicate" : change.kind];
      setSelectionNotice(saved ? (edit?.next && !duplicate ? "" : result) : `${result} Saved for this visit only.`);
      if (edit?.after?.action === "copy") await copySelectedElement(edit.after.item, updated);
      if (edit?.after?.action === "todo") addSelectionToDo(edit.after.item, updatedProject);
      if (edit?.after?.action === "chat") addSelectionToChat(edit.after.item);
      return true;
    } catch (reason) {
      if (!request.signal.aborted) setSelectionNotice(reason instanceof Error ? reason.message : "The change couldn’t be applied.");
      return false;
    } finally {
      if (selectionRequest.current === request) {
        selectionRequest.current = null;
        setSelectionPending(false);
      }
    }
  }

  function previewTemplate(change?: SectionTemplateChange) {
    if (change) void changeSelection(change, undefined, "preview");
    else setTemplateDraft(undefined);
  }

  function saveVisualMedia(updated: Project) {
    if (!saveProject(updated, { codeOnly: true }).persisted) {
      setSelectionNotice("Couldn’t save. Free browser space and retry.");
      return false;
    }
    setStorageWarning("");
    setProject(updated);
    return true;
  }

  function undoSelectionChange(redo = false) {
    const entry = redo ? edits.future.at(-1) : selectionUndo;
    if (!entry || !canRestoreEdit || selectionRequest.current) return;
    const latest = currentProject();
    if (!sameWebsiteFiles(latest.websiteCode, redo ? entry.before : entry.after) ||
        latest.workspace.generatedVersion !== (redo ? entry.version : entry.nextVersion)) {
      setSelectionUndo(undefined);
      setSelectionNotice("The website has changed since that edit.");
      return;
    }
    if (!saveVisualMedia({ ...latest, workspace:{...latest.workspace,generatedVersion:redo ? entry.nextVersion : entry.version},
      websiteCode: redo ? entry.after : entry.before })) return;
    setSelectionScroll(entry.scroll);
    setEdits(previous => redo
      ? { past: [...previous.past, entry], future: previous.future.slice(0,-1) }
      : { past: previous.past.slice(0,-1), future: [...previous.future, entry] });
    clearSelection();
    setSelectionNotice(redo ? "Visual edit redone." : "Last visual edit undone.");
  }

  function applyPlan(plan: DemoTurn) {
    const planText = formatPlan(plan);
    updateWorkspace(({ workspace }) => {
      const next = { ...workspace, plan };
      const nextSteps = workspaceSteps(next);
      return { ...next, completedSteps: workspace.completedSteps?.filter((step) => nextSteps.includes(step)) };
    }, { kind: "build", prompt: `${plan.brief}\n\n${planText}` });
    setMessage((draft) => {
      // Use in input inserts the plan as its own block. Keep any surrounding notes or edits.
      const planBlock = `\n\n${planText}\n\n`;
      let remaining = `\n\n${draft}\n\n`;
      while (planText && remaining.includes(planBlock)) remaining = remaining.replace(planBlock, "\n\n");
      return remaining.slice(2, -2);
    });
    setWorkspaceView("activity");
    resetPreview();
    const { id, name } = currentProject();
    addWorkspaceNotice(noticeScope, { topic: "projects", title: "Build preview ready", detail: name, projectId: id }, "generationSound");
    setStatus("Plan applied to the preview.");
  }

  function editRequest(text: string, mode: Intent) {
    if (dictating || busy || importingFiles || previewReviewRequest.current) return;
    if (message.trim() !== text.trim()) {
      if (message && message.length + text.length + 2 > 4000) {
        setStatus("Make room in the message before adding this text.");
        return;
      }
      insertRequest(text);
    }
    chooseIntent(mode);
    clearInterruption();
  }

  function insertRequest(text: string) {
    if (dictating || builder.pending || initial.running || previewReviewRequest.current) {
      setStatus("Finish the current request first.");
      return;
    }
    setWorkspaceView("chat");
    showConversation();
    if (message.length + (message ? 2 : 0) + text.length > 4000) {
      setStatus("Make room in the message before adding this text.");
      return;
    }
    if (previewReviewMode) closePreviewReview();
    if (smartOpen) closeSmartAssistant();
    builder.setNote("");
    setStatus("");
    appendMessage(text);
    requestAnimationFrame(() => field.current?.focus({ preventScroll: true }));
  }

  function appendMessage(text: string, focus = true, join = joinBrief) {
    draftRevision.current++;
    setMessage(previous => join(previous, text));
    if (focus) field.current?.focus({ preventScroll: true });
  }

  function addMessageText(text: string) {
    const composer = field.current;
    if (!composer || composer.readOnly) return "Finish dictation before adding text.";
    const available = 4000 - composer.value.length - (composer.value ? 2 : 0);
    if (available <= 0) return "The message has reached its 4,000-character limit.";
    appendMessage(text.slice(0, available));
    return text.length > available ? "Text added up to the 4,000-character limit." : "Added to the message.";
  }

  function addReferencePhotos(photos: BriefImage[]) {
    const current = currentProject();
    const previous = current.images ?? [];
    const added = photos.slice(0, Math.max(0, referencePhotoLimit - previous.length));
    if (!added.length) return `A project can hold up to ${referencePhotoLimit} photos.`;
    const saved = updateProject({ ...current, images: [...previous, ...added] });
    const label = added.length === 1 ? "Photo added" : `${added.length} photos added`;
    return saved ? `${label} to the project.` : `${label} for this visit.`;
  }

  function prepareComposerMenu(event: React.MouseEvent<HTMLElement>) {
    openedFromMore.current = null;
    const menu = event.currentTarget.closest("details");
    // Position the panel before the native disclosure paints, including on keyboard activation.
    if (menu && !menu.open) fitComposerMenu(menu);
  }

  function showComposerMenu(menu: HTMLDetailsElement | null, fromMore = false) {
    if (!menu) return;
    openedFromMore.current = fromMore ? menu : null;
    fitComposerMenu(menu);
    menu.open = true;
    menu.querySelector("summary")?.focus({ preventScroll: true });
  }

  function openChecklist(fromMore = false) {
    switchPanel(() => {
      setTool(undefined);
      showConversation();
      requestAnimationFrame(() => showComposerMenu(checklist.current, fromMore));
    });
  }

  function selectPlanMode(planMode?: PlanMode) {
    updateProject({ ...currentProject(), planMode });
    const menu = composerPlanning.current;
    if (!menu) return;
    menu.open = false;
    menu.querySelector("summary")?.focus();
  }

  function showConversation() {
    if (templatesOpen) stopSelecting();
    setPane("chat");
  }

  function showPlatformPreview() {
    setWideChat(false);
    setCodeOpen(false);
    setPane("preview");
    requestAnimationFrame(() => viewport.current?.focus());
  }

  function toggleElementSelection() {
    if (selecting) stopSelecting();
    else {
      if (codeOpen || pane !== "preview") showPlatformPreview();
      setSelecting(true);
    }
  }

  function switchPanel(showNext: () => void) {
    const current = toolDialog.current;
    if (!current?.open) showNext();
    else if (current.getAttribute("aria-busy") !== "true") closeAnimatedPanel(current, showNext);
  }

  function openWorkspaceSettings(page: WorkspaceSettingsTool, addItem = false) {
    switchPanel(() => {
      if (workspaceSettingsEntry(id)?.page !== page) {
        try {
          window.history.pushState({ usebydevWorkspaceSettings: { projectId: id, page, addItem } }, "");
        } catch {
          // The in-page Back button still works if history is unavailable.
        }
      }
      setStartAddingSettingsItem(addItem);
      setTool(page);
    });
  }

  function dismissWorkspaceSettings() {
    const panel = toolDialog.current;
    function finish() {
      // Forward can restore this page before its exit animation has finished.
      const entry = workspaceSettingsEntry(id);
      if (panel && toolDialog.current === panel && entry && entry.page === tool) {
        panel.removeAttribute("data-closing");
        panel.showModal();
      } else {
        if (entry) setStartAddingSettingsItem(entry.addItem);
        setTool((current) => isWorkspaceSettingsTool(current) ? entry?.page : current);
      }
    }
    if (panel?.open) closeAnimatedPanel(panel, finish);
    else finish();
  }

  function backFromWorkspaceSettings() {
    if (returningFromSettings.current) return;
    if (workspaceSettingsEntry(id)) {
      returningFromSettings.current = true;
      window.history.back();
    } else {
      dismissWorkspaceSettings();
    }
  }

  function rememberWorkspaceSettingsSection(section: SettingsPage) {
    const state = window.history.state;
    const entry = state?.usebydevWorkspaceSettings;
    if (!isWorkspaceSettingsTool(tool) || workspaceSettingsEntry(id)?.page !== tool) return;
    try {
      window.history.replaceState({ ...state, usebydevWorkspaceSettings: { ...entry, projectId: id, page: tool, section } }, "");
    } catch {
      // Settings can still be used for this visit when history is unavailable.
    }
  }

  function openTool(next: ProjectTool) {
    if (mediaDirty && (next === "source" || next === "publish" || next === "repository")) return;
    if (next==="publish" && (builder.pending || codeDirty || selectionPending || templatesOpen)) return;
    if (awaitingBuild && (next === "source" || next === "publish" || next === "storage")) return;
    if (textEditor && (next === "source" || next === "publish")) {
      setSelectionNotice("Choose Done or Cancel to finish editing the text.");
      return;
    }
    const headerEntry = next === "domains" ? "storage" : next;
    const anchor = editorHeader.current?.querySelector<HTMLButtonElement>(`[data-project-header-tool="${headerEntry}"]`) ?? undefined;
    switchPanel(() => {
      if (next === "source") {
        setTool(undefined);
        setHeaderAnchor(undefined);
        if (codeActive) {
          showPlatformPreview();
        } else {
          stopSelecting();
          setPane("preview");
          setCodeVisited(true);
          setCodeOpen(true);
        }
        return;
      }
      if (next === "share") setAccessAnchor(undefined);
      setHeaderAnchor(anchor?.offsetWidth ? anchor : undefined);
      setTool(next === headerTool ? undefined : next);
    });
  }

  function openAccess(anchor: HTMLButtonElement | undefined, panel: "share" | "team") {
    switchPanel(() => {
      setHeaderAnchor(undefined);
      setAccessAnchor(anchor);
      setTool(panel);
    });
  }

  function toggleEditorMenu(event: MouseEvent<HTMLButtonElement>) {
    const anchor = event.currentTarget;
    anchor.focus({ preventScroll: true });
    setMenuAnchor(previous => previous === anchor ? undefined : anchor);
  }

  function selectEditorAction(action: EditorAction) {
    if (!menuAnchor) return;
    switch (action) {
      case "share":
      case "team": return openAccess(menuAnchor, action);
      case "store": return switchPanel(() => setStoreOpen(true));
      case "restore": return openRestorePoints();
      case "knowledge": return openProjectKnowledge();
      case "settings": return openProjectSettings(menuAnchor);
      case "preview": return showPlatformPreview();
      default: return openTool(action);
    }
  }

  const workspaceMenu = <button type="button" className="icon-button project-tools-toggle" aria-label="Workspace tools"
    data-menu="workspace" aria-haspopup="dialog" aria-expanded={menuAnchor?.dataset.menu === "workspace"}
    aria-controls={menuAnchor?.dataset.menu === "workspace" ? "editor-actions" : undefined} onClick={toggleEditorMenu}>
    <SlidersHorizontal size={17} aria-hidden="true" />
    {needsAttention && <span className="editor-alert" aria-label="Preview needs attention" />}
  </button>;

  function openProjectSettings(anchor: HTMLButtonElement) {
    switchPanel(() => { setSettingsAnchor(anchor); setTool("settings"); });
  }

  // A storage read creates new file and chat objects. Keep the running preview
  // and conversation intact when a drawer only needs its own saved data.
  function syncDrawerData(changes: Pick<Project, "knowledge" | "checkpoints">) {
    setProject(previous => previous?.id === id ? { ...previous, ...changes } : previous);
  }

  function openProjectKnowledge() {
    switchPanel(() => {
      syncDrawerData({ knowledge: currentProject().knowledge });
      setTool("knowledge-notes");
    });
  }

  function saveCheckpoints(current: Project, checkpoints: ProjectCheckpoint[]) {
    const persisted = persistProject({ ...current, checkpoints });
    syncDrawerData({ checkpoints });
    return persisted;
  }

  function openRestorePoints() {
    switchPanel(() => {
      setSavedView(undefined);
      const current = currentProject();
      if (current.checkpoints) syncDrawerData({ checkpoints: current.checkpoints });
      else saveCheckpoints(current, [createCheckpoint(current, "initial")]);
      setTool("restore");
    });
  }

  function saveCheckpoint() {
    const current = currentProject();
    const checkpoints = [createCheckpoint(current, "manual"), ...(current.checkpoints ?? [])];
    return saveCheckpoints(current, checkpoints) ? "Checkpoint saved." : "Checkpoint saved for this visit only.";
  }

  function restoreCheckpoint(id: string) {
    if(mediaDirty || builder.pending || initial.running || selectionPending || codeDirty || textEditor) return "Finish your current edit before restoring.";
    if (storageWarning) return "Save your current changes before restoring a version.";
    const current = currentProject();
    const savedProject = loadProjects().projects.find(item => item.id === current.id);
    if (!savedProject || savedProject.trashed || !sameWebsiteFiles(project.websiteCode, current.websiteCode) ||
        JSON.stringify(project.websiteFolders) !== JSON.stringify(current.websiteFolders) ||
        JSON.stringify(workspace) !== JSON.stringify(current.workspace) || project.prompt !== current.prompt ||
        project.target !== current.target) {
      return "The project changed in another tab. Reload it before restoring a version.";
    }
    setSavedView(undefined);
    const point = current.checkpoints?.find((entry) => entry.id === id);
    if (!point) {
      syncDrawerData({ checkpoints: current.checkpoints });
      return "This checkpoint is no longer available.";
    }
    const checkpoints = [createCheckpoint(current, "before-restore"), ...current.checkpoints];
    const websiteCode = point.websiteCode === undefined ? current.websiteCode : point.websiteCode ?? undefined;
    const websiteFolders = point.websiteCode === undefined ? current.websiteFolders : point.websiteFolders;
    const saved = updateProject({ ...current, checkpoints, workspace: point.workspace, prompt: point.prompt, websiteCode, websiteFolders });
    setWorkspaceView("activity");
    resetPreview();
    setStatus("Project restored from a checkpoint.");
    return saved ? "Project restored. Undo checkpoint saved." : "Project restored for this visit only. Undo is available for this visit.";
  }

  function deleteCheckpoint(id: string) {
    const current = currentProject();
    const checkpoints = (current.checkpoints ?? []).filter((point) => point.id !== id);
    return saveCheckpoints(current, checkpoints) ? "Checkpoint deleted." : "Checkpoint removed for this visit only.";
  }

  function editKnowledge(change: (current: Knowledge) => Knowledge) {
    const current = currentProject();
    return updateProject({ ...current, knowledge: change(current.knowledge ?? emptyKnowledge) }, true);
  }

  function clearConversation() {
    clearInterruption();
    const current = currentProject();
    if (!current.workspace.turns.length) return "The conversation is already empty.";
    const checkpoints = [createCheckpoint(current, "before-clear"), ...(current.checkpoints ?? [])];
    const saved = updateProject({ ...current, workspace: { ...current.workspace, turns: [] }, checkpoints });
    setWorkspaceView("chat");
    return saved ? "Conversation cleared. A restore point is available." : "Conversation cleared for this visit. A restore point is available this session.";
  }

  function runAudit(kind: AuditKind) {
    setAudit(inspectProject(kind, currentProject(), viewport.current, storageWarning));
    switchPanel(() => setTool("audit"));
  }

  const toolPanelProps = {
    report, previewLoadFailed,
    preparePublish:()=>{
      if(builder.pending || initial.running || codeDirty || textEditor || selectionPending || storageWarning)return false;
      const current=currentProject();
      if(!sameWebsiteFiles(current.websiteCode,project.websiteCode) || project.favicon!==current.favicon || project.name!==current.name || current.prompt!==project.prompt)return false;
      const last=current.checkpoints?.[0];
      if(last?.kind==="manual" && last.websiteCode!==undefined && sameWebsiteFiles(last.websiteCode??undefined,current.websiteCode) && current.prompt===last.prompt && JSON.stringify(last.workspace)===JSON.stringify(current.workspace))return true;
      return saveCheckpoints(current, [createCheckpoint(current, "manual"), ...(current.checkpoints ?? [])]);
    },
    project: { ...project, workspace },
    site,
    viewport,
    previewPath,
    fileCount: previewFiles?.length,
    navigationWarning: mediaDirty ? "Save or cancel your media changes before leaving." : codeDirty ? "Save your code changes before leaving this project." : textEditor ? "Finish editing the selected text before leaving this project." : undefined,
    onOpen: openTool,
    onTeam: () => openAccess(accessAnchor, "team"),
    onPreview: () => switchPanel(() => {
      setTool(undefined);
      setExpanded(true);
      showPlatformPreview();
    }),
    onUpdate: (changes) => updateProject({ ...currentProject(), ...changes }),
    onChat: () => switchPanel(() => { setWorkspaceView("chat"); setTool(undefined); }),
    onChecklist: () => openChecklist(),
  } satisfies Omit<ComponentProps<typeof ProjectToolsPanel>, "tool" | "dialog" | "onClose">;

  return <div className="project-editor" data-pane={pane} data-preview-expanded={expanded}
    data-wide-chat={wideChat && workspaceView === "chat" && !expanded && !codeOpen && !templatesOpen && !previewReviewMode && !selecting} data-reviewing-preview={Boolean(previewReview || (preferences.showChecks && previewFiles))}
    data-page-reload-pending={(!previewReady && !previewLoadFailed) || undefined}>
    <header className="project-editor-header" data-code-active={codeActive} ref={editorHeader}>
      <div className="project-editor-title">
        <button type="button" className="icon-button project-navigation-button" data-project-header-tool="projects"
          onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); openTool("projects"); }}
          aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"} aria-haspopup="dialog"
          aria-expanded={sidebarOpen} aria-controls={sidebarOpen ? "project-tool-panel" : undefined} data-tooltip-placement="bottom">
          <Menu size={19} strokeWidth={1.75} aria-hidden="true" />
        </button>
        <Image className="project-brand-mark" src="/favicon.svg" alt="Usebydev" width={36} height={36} loading="eager" />
        <h1><button type="button" data-project-header-tool="more" aria-haspopup="dialog" aria-expanded={tool === "more"}
          data-tooltip="Project info and rename" data-tooltip-placement="bottom" onClick={() => openTool("more")}>
          <span>{project.name}</span><ChevronDown size={15} aria-hidden="true" />
        </button></h1>
        {mediaDirty ? <span className="media-unsaved">Unsaved changes</span> : <SaveStatus key={id} id={id} storageKey={projectStorageKey} account={draftOwner} warning={!!storageWarning || codeDirty} onClick={openRestorePoints}/> }
      </div>
      <div className="project-header-actions">
        {codeActive ? <div className="project-header-code-actions" role="group" aria-label="Code actions" ref={setCodeActions} />
          : <div className="project-header-integrations" role="group" aria-label="Project tools">
          {headerIntegrations.map(({ tool: item, label, icon: Icon }) => <button key={item} type="button" className="project-header-tool"
            data-project-header-tool={item} disabled={(awaitingBuild && item === "source") || (mediaDirty && (item === "repository" || item === "source"))} aria-haspopup={item === "source" ? undefined : "dialog"}
            aria-expanded={headerTool === item}
            aria-controls={item === "source" ? (codeVisited ? "project-code-workspace" : undefined) : headerTool === item ? "project-tool-panel" : undefined}
            data-tooltip={item === "source" && codeDirty ? "Code · Unsaved changes" : undefined}
            data-tooltip-placement="bottom" onClick={() => openTool(item)}>
            <Icon size={17} aria-hidden="true" />
            <span>{label}</span>
            {item === "repository" && <ChevronDown className="project-header-caret" size={13} aria-hidden="true" />}
          </button>)}
          <button type="button" className="project-header-tool editor-share" aria-label="Share website"
            aria-haspopup="dialog" aria-expanded={tool === "share"} onClick={event => openAccess(event.currentTarget, "share")}>
            <Share2 size={16} aria-hidden="true" />Share
          </button>
        </div>}
        <div className="project-header-primary-actions">
          <button type="button" className="secondary project-publish-button project-header-publish" data-project-header-tool="publish" aria-haspopup="dialog" disabled={mediaDirty || awaitingBuild || builder.pending || selectionPending || templatesOpen || codeDirty || Boolean(textEditor)} data-tooltip={mediaDirty ? "Save or cancel your media changes before publishing" : textEditor ? "Finish editing the text before publishing" : codeDirty ? "Save your code changes before publishing" : undefined} aria-expanded={tool === "publish"}
            aria-controls={tool === "publish" ? "project-tool-panel" : undefined} data-tooltip-placement="bottom" onClick={() => openTool("publish")}><Rocket size={16} aria-hidden="true" />Publish</button>
          <button type="button" className="icon-button" data-menu="project" aria-label="Project actions" aria-haspopup="dialog"
            aria-expanded={menuAnchor?.dataset.menu === "project"} aria-controls={menuAnchor?.dataset.menu === "project" ? "editor-actions" : undefined}
            data-tooltip-placement="bottom" onClick={toggleEditorMenu}><Ellipsis size={19} aria-hidden="true" /></button>
        </div>
      </div>
    </header>
    <div className="project-pane-switch" role="group" aria-label="Workspace view">
      <button type="button" aria-pressed={pane === "chat"} onClick={showConversation}>Workspace</button>
      <button type="button" aria-pressed={pane === "preview"} onClick={() => codeOpen ? setPane("preview") : showPlatformPreview()}>{codeOpen ? "Code" : "Preview"}</button>
      {workspaceMenu}
    </div>
    <ProjectSplit templatesRef={setTemplatesHost}>
      <section id="project-conversation-pane" data-media={!!media} className="project-conversation" aria-label="Project conversation" inert={templatesOpen}>
        <div ref={workspaceToolbar} className="project-workspace-toolbar" role="group" aria-label="Project workspace">
          <div className="project-workspace-views" role="group" aria-label="Project workspace view">
            <button type="button" aria-pressed={!media && workspaceView === "chat"} disabled={mediaDirty} aria-label={pendingPlan ? "Chat, new plan" : undefined}
              onClick={() => {if (media) stopSelecting(); setWorkspaceView("chat");}}><MessageSquare size={16} aria-hidden="true" />Chat{pendingPlan && <span aria-hidden="true" className="project-pending-plan" />}</button>
            <button type="button" aria-pressed={!media && workspaceView === "activity"} disabled={mediaDirty} onClick={() => {if (media) stopSelecting(); setWorkspaceView("activity");}}><Activity size={16} aria-hidden="true" />Activity</button>
            <button ref={mediaButton} type="button" aria-pressed={!!media} disabled={!!media || mediaBlocked}
              onClick={() => openMedia({mode:"library",target:selection && ["img","svg","video"].includes(selection.tag) ? selection : undefined})}>
              <ImageIcon size={16} aria-hidden="true" />Media
            </button>
            <button type="button" className="project-mobile-control" onClick={() => codeOpen ? setPane("preview") : showPlatformPreview()}>
              {codeOpen ? <CodeXml size={16} /> : <Monitor size={16} />}{codeOpen ? "Code" : "Preview"}
            </button>
          </div>
          <div className="editor-shortcuts" role="group" aria-label="Project tools">
            <ToolButton label="Version history & backup" onClick={openRestorePoints}><History size={16} aria-hidden="true" /><span className="editor-tool-label">History</span></ToolButton>
            <ToolButton label="Project knowledge" onClick={openProjectKnowledge}><BrainCircuit size={16} aria-hidden="true" /><span className="editor-tool-label">Knowledge</span></ToolButton>
            <AuditMenu onRun={runAudit} attention={needsAttention} />
          </div>
          <div className="editor-utilities">
            {!media && workspaceView === "chat" && <ChatSearch key={id} turns={workspace.turns} />}
            {workspaceView === "chat" && !codeOpen && !previewReviewMode && !selecting &&
              <button type="button" className="icon-button talk-expand" onClick={() => setWideChat(open => !open)}
                aria-label={wideChat ? "Show split view" : "Expand chat"}>
                {wideChat ? <Minimize2 size={16} aria-hidden /> : <Maximize2 size={16} aria-hidden />}
              </button>}
            <button type="button" className="icon-button editor-settings" aria-label="Project settings" aria-haspopup="dialog"
              onClick={event => openProjectSettings(event.currentTarget)}><Settings size={16} aria-hidden="true" /></button>
            {workspaceMenu}
          </div>
        </div>
        {media && previewFiles && <ImageEditor key={media.id} files={previewFiles} references={project.images} request={media} action={mediaAction}
          scope={JSON.stringify([projectStorageKey,id])} pending={selectionPending} mobile={mobile}
          onMobile={setMobile} onPreview={setMediaPreview} onSelect={pickElement} onDirty={setMediaDirty}
          onClose={()=>{stopSelecting(); requestAnimationFrame(()=>mediaButton.current?.focus({preventScroll:true}));}}
          showPreview={showPlatformPreview} notice={selectionNotice}
          onApply={async change=>{
            const saved = await changeSelection(change);
            if (saved) showPlatformPreview();
            return saved;
          }}
          onAsk={draftOwner && selection && !builder.pending ? ()=>{
            closeMedia();
            runSelectionAction("chat");
            if (selection.tag === "svg") {
              setIntent("build");
              setMessage(current=>[current,"Redraw the "+selection.label.slice(0,100)+" illustration. Keep the rest of the page unchanged. "].filter(Boolean).join("\n").slice(0,4000));
            }
          } : undefined}/>}
        {workspaceView === "activity" && awaitingBuild
          ? <BuildBrief timing={firstJob} plan={workspace.plan} running={initial.running} preview={showPlatformPreview} />
          : workspaceView === "activity" ? <BuildActivity plan={workspace.plan} generatedBrief={workspace.generatedVersion ? workspace.plan.brief : undefined} saved={!storageWarning} nextStep={nextStep} pendingPlan={pendingPlan}
          status={isBuilding ? "Working on your update" : previewFiles ? checks.label : undefined}
          previewUpdate={latestPreviewChange && !isPlanTurn(latestPreviewChange) && !latestPreviewChange.undone ? latestPreviewChange.reply : undefined}
          onReview={() => setWorkspaceView("chat")}>
            {working && <WorkSteps activity={working} />}
            {!working && previewFeedback}
          </BuildActivity> : <DemoChat inProject turns={workspace.turns} activity={working} awaiting={awaitingBuild}
          onActivity={() => setWorkspaceView("activity")}
          review={previewFiles && <>
            {previewFeedback}
            {compare && previousEdit?.websiteCode && project.websiteCode &&
              <EditReview key={previousEdit.id} before={previousEdit.websiteCode} after={project.websiteCode}
                disabled={preventUndo} compare={compare} undo={undoLatestEdit} />}
          </>}
          retry={awaitingBuild && !busy && !pendingPlan ? retryBuild : undefined}
          failedRequest={failedRequest && {
            prompt: failedRequest.question, reason: builder.note, retained: !!previewFiles,
            retry: () => void askProject(failedRequest.question, failedRequest.mode, failedRequest.base, false, failedRequest.target),
            edit: () => editRequest(failedRequest.question, failedRequest.mode === "project" ? "build" : failedRequest.mode),
          }}
          onEditPlan={draftOwner ? text => editRequest(text, "plan") : undefined}
          pausedReason={initial.error} canCreate={!busy && !dictating && !previewReview && !importingFiles}
          autoScroll={preferences.autoScroll} showChecks={preferences.showChecks} showTimestamps={preferences.showTimestamps}
          onImprove={draftOwner ? turn => void askProject("Improve this plan, keeping the same goal.", "plan", turn) : improvePlan}
          onIssueAnswer={answerProjectIssue}
          previewReview={previewReview} onShowPreview={showPlatformPreview}
          readingTurn={readingTurn} assistantDraft={pending && { turn: pending, onDraft: draftAssistantRequest }}
          onApply={text => insertRequest(text)} onBuild={draftOwner ? turn => void askProject(turn.brief, "build", turn) : applyPlan} onFollowUp={() => field.current?.focus()} />}
        <form className="composer project-editor-composer" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && !event.defaultPrevented && writingExpanded && event.target === field.current) {
              event.preventDefault();
              setWritingExpanded(false);
              return;
            }
            if (event.key !== "Escape" || event.defaultPrevented || !(smartOpen || previewReviewMode)) return;
            event.preventDefault();
            if (previewReviewMode) closePreviewReview();
            else closeSmartAssistant();
          }}>
          <div className="chat-control-row" onKeyDown={event => {
            if (event.key !== "Escape" || !(event.target instanceof Element)) return;
            const menu = event.target.closest<HTMLDetailsElement>("details[open]");
            if (!menu) return;
            event.preventDefault();
            menu.open = false;
            const trigger = openedFromMore.current === menu ? moreTrigger.current : menu.querySelector("summary");
            trigger?.focus({ preventScroll: true });
          }}>
            {steps.length > 0 && <details className="project-todo" name="project-options" ref={checklist}>
              <summary onClick={prepareComposerMenu}
                aria-label={"My tasks, " + completed.length + " of " + steps.length + " reviewed"}>
                <ListChecks size={17} aria-hidden="true" />
                <strong>My tasks</strong>
                <span>{completed.length} of {steps.length}<span className="task-suffix"> reviewed</span></span>
                <span className="task-track" aria-hidden="true"><span style={{ width: (100 * completed.length / steps.length) + "%" }} /></span>
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              <ul><li><small>Tick the items you’ve reviewed.</small></li>{steps.map((step) => <li key={step}><label><input type="checkbox" disabled={busy} checked={completed.includes(step)} onChange={({ target }) => {
                const checked = target.checked;
                updateWorkspace(({ workspace }) => {
                  const next = (workspace.completedSteps ?? []).filter((item) => item !== step);
                  return { ...workspace, completedSteps: checked ? [...next, step] : next };
                });
              }} />{step}</label>
                {workspace.additionalSteps?.includes(step) && <button className="icon-button project-todo-remove" type="button" disabled={busy} aria-label={`Remove checklist item: ${step}`}
                  onClick={() => updateWorkspace(({ workspace }) => ({
                    ...workspace, additionalSteps: workspace.additionalSteps?.filter((item) => item !== step),
                    completedSteps: workspace.completedSteps?.filter((item) => item !== step),
                  }))}><X size={14} aria-hidden="true" /></button>}
              </li>)}</ul>
            </details>}
            <details ref={composerPlatforms} name="project-options" className="composer-menu project-composer-platforms">
              <summary onClick={prepareComposerMenu} aria-label="Project platforms"
                aria-description={platformNames.join(", ") || "No platform selected"}>
                {platforms.slice(0, 2).map(({ id, icon }) => {
                  const Icon = id === "web" ? Monitor : icon;
                  return <Icon key={id} data-platform={id} className="project-platform-icon" size={15} aria-hidden="true" />;
                })}
                <span>{targetSummary || "Platforms"}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              <fieldset className="platform-options composer-menu-panel" disabled={busy}>
                <legend className="sr-only">Project platforms</legend>
                {targets.map(({ id, name }) => <div className="editor-platform-choice" key={id}>
                  <label><input type="checkbox" checked={selectedTargets.includes(id)} onChange={() => changeTarget(id)} />{name}</label>
                  {selectedTargets.includes(id) && platforms.length > 1 && <button type="button" aria-pressed={primaryPlatform?.id === id}
                    aria-label={`Make ${name} the primary platform`} onClick={() => changePlatforms(id, true)}>
                    {primaryPlatform?.id === id ? "Primary" : "Set primary"}
                  </button>}
                </div>)}
              </fieldset>
            </details>
          </div>
          {draftOwner && !smartOpen && !previewReviewMode &&
            <VisualReference photos={project.images} busy={builder.pending || initial.running || importingFiles}
              chosen={selectedPhoto} onChange={photo => setReference(photo ? { project: id, photo } : undefined)} />}
            {interrupted && draftOwner && !smartOpen && !previewReviewMode && !builder.pending &&
              <div className="ub-retry" role="status">
                <span>Previous request interrupted. Review before sending.{interrupted.photo && " Select your photo again."}
                  {interrupted.selection && !selection && " Select the element again."}</span>
                <button type="button" disabled={dictating || (message.trim() !== interrupted.prompt && message.length + interrupted.prompt.length + 2 > 4000)}
                  onClick={() => {
                    chooseIntent(interrupted.mode);
                    if (message.trim() !== interrupted.prompt) appendMessage(interrupted.prompt);
                    clearInterruption();
                  }}>{message && message.trim() !== interrupted.prompt ? "Append request" : "Resume draft"}</button>
                <button type="button" onClick={clearInterruption}>Dismiss</button>
              </div>}
            {replaceRequest && <div className="ub-retry" role="alert">
              Rebuilding replaces custom files. A restore point will be kept.
              <button type="button" onClick={() => {
                setReplaceRequest(undefined);
                if (sameWebsiteFiles(currentProject().websiteCode,replaceRequest.files))
                  void askProject(replaceRequest.question,"build",replaceRequest.base,true);
                else builder.setNote("Files have changed. Review the latest version first.");
              }}>Rebuild</button>
              <button type="button" onClick={()=>{setReplaceRequest(undefined);field.current?.focus()}}>Cancel</button>
            </div>}
          {previewReviewMode && <div className="project-preview-review-banner" id="project-preview-review-banner">
            <Eye size={18} aria-hidden="true" />
            <p id="project-preview-review-hint">Please describe the problem. I’ll check it in the preview.</p>
            <button type="button" className="icon-button" aria-label="Close preview review" onClick={closePreviewReview}><X size={16} aria-hidden="true" /></button>
          </div>}
          {selection && draftOwner && !smartOpen && !previewReviewMode && !textEditor &&
            <div className="project-selection-chip" title={selection.label}>
              {selection.tag === "img" || selection.tag === "svg" ? <ImageIcon size={15} /> : <MousePointer2 size={15} />}
              <span>{selection.label}</span>
              <button type="button" aria-label="Remove selected element" onClick={() => {
                stopSelecting();
                field.current?.focus({ preventScroll: true });
              }}><X size={14} /></button>
            </div>}
          <div className="project-writing-space" data-expanded={writingExpanded}>
            <label className="sr-only" htmlFor="project-message">{previewReviewMode ? "Describe the preview problem" : smartOpen ? "Ask about your project" : "Describe what to build or change"}</label>
            <textarea ref={field} id="project-message" placeholder={draftOwner && !smartOpen && !previewReviewMode && composerIntent !== "build" ? (composerIntent === "ask" ? "Ask about your project…" : "What should we plan?") : previewReviewMode ? "Describe the problem…" : smartOpen ? "Ask about your project…" : "Describe what to build or change…"}
              aria-describedby={previewReviewMode ? "project-preview-review-hint" : undefined} rows={1} value={inputValue} maxLength={briefLimit} readOnly={dictating} aria-invalid={overLimit}
              onChange={(event) => {
                draftRevision.current++;
                if (builder.pending) setTypingNext(true);
                else builder.setNote("");
                setMessage(event.target.value);
              }} onKeyDown={(event) => {
                if (!preferences.enterToSend || event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
                event.preventDefault();
                if (!event.repeat) event.currentTarget.form?.requestSubmit();
              }} />
            <button type="button" className="icon-button project-writing-toggle" aria-controls="project-message"
              aria-label={writingExpanded ? "Collapse message" : "Expand message"} aria-expanded={writingExpanded}
              onMouseDown={event => event.preventDefault()} onClick={() => {
                setWritingExpanded(open => !open);
                field.current?.focus({ preventScroll: true });
              }}>
              {writingExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
          </div>
          <div className="project-update-status" role="status">
            {storageWarning || (overLimit ? "Shorten your message to 4,000 characters to send."
              : builder.pending && builder.activity
              ? (workspaceView === "activity" ? <ChatWork activity={builder.activity} /> : null)
              : failedRequest && workspaceView === "chat" ? status : builder.note || status)}
          </div>
          <div className="composer-footer" role="group" aria-label="Project composer tools" onKeyDown={(event) => {
            if (event.key !== "Escape" || !(event.target instanceof Element)) return;
            const menu = event.target.closest<HTMLDetailsElement>("details[open]");
            if (menu) {
              event.preventDefault();
              menu.open = false;
              if (menu.classList.contains("mic-settings")) moreTrigger.current?.focus();
              else menu.querySelector("summary")?.focus();
            } else if (toolsOpen) {
              event.preventDefault();
              closeTools();
            }
          }}>
            <div className="composer-tools project-composer-actions">
              <ProjectAddMenu key={project.id} project={project} importing={importingFiles} dictating={dictating}
                onImporting={setImportingFiles} onStatus={setStatus} onAddText={addMessageText} onAddPhotos={addReferencePhotos} onRemovePhoto={(photoId) => {
                  const current = currentProject();
                  if (selectedPhoto?.id === photoId) setReference(undefined);
                  updateProject({ ...current, images: current.images?.filter(({ id }) => id !== photoId) });
                }} onToggleVersion={changeTarget} onSkillChange={async (skillId, enabled) => {
                  try {
                    const error = await saveSkillChange(id, { type: "toggle", id: skillId, enabled });
                    const saved = loadProjects().projects.find(item => item.id === id);
                    if (saved) setProject(current => current?.id === id ? { ...current, skills: saved.skills } : current);
                    setStatus(error ?? "");
                  } catch {
                    setStatus("Skill change not saved. Check browser storage and try again.");
                  }
                }} onOpen={(destination, anchor, addItem) => {
                  if (destination === "settings") openProjectSettings(anchor);
                  else if (isWorkspaceSettingsTool(destination)) openWorkspaceSettings(destination, addItem);
                  else openTool(destination);
                }} />
              <button type="button" className="icon-button project-smart" aria-label="Smart Assistant" aria-pressed={smartOpen}
                disabled={busy || !!previewReview} onClick={toggleSmartAssistant}><Sparkles size={17} aria-hidden="true" /><span>Smart</span></button>
              <button type="button" className="icon-button" aria-label="Select website element" aria-pressed={selecting} disabled={busy || !previewReady || !previewFiles} onClick={toggleElementSelection}><SquareDashedMousePointer size={18} aria-hidden="true" /></button>
              <button type="button" className="icon-button project-preview-review-toggle" ref={reviewShortcut}
                aria-label="Review preview" aria-pressed={previewReviewMode} disabled={busy || !!previewReview} onClick={togglePreviewReview}>
                <Eye size={18} aria-hidden="true" />
              </button>
              <button type="button" className="icon-button project-restore-shortcut" aria-haspopup="dialog"
                aria-label="View restore points" aria-description={restoreCount + " saved"} onClick={openRestorePoints}>
                <History size={18} aria-hidden="true" /><span aria-hidden="true">{restoreCount}</span>
              </button>
              <div className="project-more" ref={moreTools}>
                <button type="button" className="icon-button" ref={moreTrigger} aria-label="More tools" aria-expanded={toolsOpen}
                  data-settings-placement="composer" onClick={() => setToolsOpen(open => !open)}>
                  <Ellipsis size={18} aria-hidden="true" />
                </button>
                {toolsOpen && <div className="project-more-panel" role="group" aria-label="More project tools">
                  <button type="button" className="select-narrow" aria-pressed={selecting} disabled={busy || !previewReady || !previewFiles}
                    onClick={() => { closeTools(); toggleElementSelection(); }}>
                    <SquareDashedMousePointer size={17} />Select website element
                  </button>
                  {steps.length > 0 && <button type="button" onClick={() => { closeTools(); openChecklist(true); }}>
                    <ListChecks size={17} aria-hidden="true" />My tasks<span>{completed.length}/{steps.length}</span>
                  </button>}
                  <button type="button" aria-haspopup="dialog" onClick={() => { closeTools(); openRestorePoints(); }}>
                    <ScrollText size={17} aria-hidden="true" />Restore points<span>{restoreCount}</span>
                  </button>
                  <button type="button" aria-pressed={previewReviewMode} disabled={busy || !!previewReview}
                    onClick={() => { closeTools(); togglePreviewReview(); }}>
                    <Eye size={17} aria-hidden="true" />Review website preview
                  </button>
                  <button type="button" onClick={() => { closeTools(); showComposerMenu(composerPlatforms.current, true); }}>
                    <Globe2 size={17} aria-hidden="true" />Project platforms
                  </button>
                  <details ref={composerPlanning} name="project-options" className="composer-menu project-composer-planning">
                    <summary aria-label="Plan detail" aria-controls="project-plan-options"
                      aria-description={activePlan?.label} data-tooltip={activePlan ? `Plan detail: ${activePlan.label}` : undefined}>
                      <ListChecks size={17} aria-hidden="true" />Plan detail
                      {activePlan && <span className="project-planning-badge" aria-hidden="true">{activePlan.badge}</span>}
                      <ChevronDown size={15} />
                    </summary>
                    <div id="project-plan-options" className="composer-menu-panel plan-panel" role="group" aria-labelledby="project-planning-heading">
                      <h2 id="project-planning-heading">Plan detail</h2>
                      {planOptions.map(({ id, label, description, icon: Icon }) => (
                        <button key={id} type="button" disabled={busy} className="composer-menu-option" aria-pressed={activePlan?.id === id} onClick={() => selectPlanMode(id)}>
                          <Icon size={18} aria-hidden="true" />
                          <span>{label}<small>{description}</small></span>
                          {activePlan?.id === id && <Check className="plan-check" size={17} aria-hidden="true" />}
                        </button>
                      ))}
                      <div className="plan-off" data-available={Boolean(activePlan)}>
                        <button type="button" disabled={busy} className="composer-menu-option" onClick={() => selectPlanMode()}>
                          <X size={18} aria-hidden="true" />Use default detail
                        </button>
                      </div>
                    </div>
                  </details>
                  <button type="button" onClick={openMicrophoneSettings}><Mic size={17} aria-hidden="true" />Microphone settings</button>
                  <button type="button" onClick={() => { closeTools(); setWorkspaceView(workspaceView === "chat" ? "activity" : "chat"); }}>
                    <MessageSquareCode size={17} aria-hidden="true" />{workspaceView === "chat" ? "Build activity" : "Project chat"}
                  </button>
                  <button type="button" aria-haspopup="dialog" onClick={() => {
                    closeTools();
                    if (moreTrigger.current) openProjectSettings(moreTrigger.current);
                  }}><Settings2 size={17} aria-hidden="true" />Settings</button>
                </div>}
              </div>
            </div>
            <div className="composer-tools project-composer-input-actions">
              {draftOwner && <BuildUsage busy={busy} meter />}
              <MicrophoneControls key={id} projectEditor {...dictation.controls} draft={message} onTranscript={(words, focus) => appendMessage(words, focus, joinDictation)} onSend={sendMessage}
                context={previewReviewMode ? "review" : smartOpen ? "smart" : intent} />
              {draftOwner && !smartOpen && !previewReviewMode && <IntentPicker busy={busy} value={composerIntent} onChange={chooseIntent} />}
              {initial.running ? <button type="button" className="create project-preview-review-stop"
                  aria-label="Stop generating" title="Stop generating" onClick={() => { initial.stop(); field.current?.focus({ preventScroll: true }); }}><Square size={14} fill="currentColor" /></button>
                : builder.pending ? <button type="button" className="create project-preview-review-stop"
                      aria-label="Stop generating" title="Stop generating" onClick={event => { event.preventDefault(); builder.cancel(); clearInterruption(); field.current?.focus({ preventScroll: true }); }}><Square size={14} fill="currentColor" /></button>
                    : previewReview ? <button type="button" className="create project-preview-review-stop" aria-label="Stop preview review"
                onClick={() => previewReviewRequest.current?.abort()}><Square size={14} fill="currentColor" aria-hidden="true" /></button>
                : <button type="submit" title={dictating ? "Finish and send" : draftOwner && !smartOpen && !previewReviewMode ? ({ask:"Ask a question",plan:"Create a plan",build:"Send build request"})[intent] : "Send message"} className="create project-composer-send" aria-label="Send project message" disabled={busy || importingFiles || overLimit || (dictating ? !dictation.canSend : !message.trim())}><ArrowUp size={19} aria-hidden="true" /></button>}
            </div>
          </div>
        </form>
      </section>
      <section id="project-preview-pane" className="project-preview-pane" aria-label="Website workspace">
        <div className="project-preview-surface" inert={codeActive} onKeyDown={(event) => {
          if (!(event.shiftKey ? canRedoSelection : canUndoSelection) || event.defaultPrevented || event.nativeEvent.isComposing || event.altKey
            || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
          if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return;
          event.preventDefault();
          undoSelectionChange(event.shiftKey);
        }}>
          <div className="project-preview-toolbar">
            <button type="button" className="icon-button" onClick={previewLoadFailed && previewFiles ? retryPreview : refreshPage} disabled={awaitingBuild || mediaDirty} aria-label="Refresh page"
              aria-disabled={Boolean(storageWarning)} data-tooltip={storageWarning || "Refresh page"}>
              <RotateCw size={17} aria-hidden="true" />
            </button>
            {(selectionUndo || edits.future.length > 0) && <div className="media-history">
              <button type="button" className="icon-button" aria-label="Undo visual edit" disabled={!canUndoSelection} onClick={()=>undoSelectionChange()}><Undo2 size={16}/></button>
              <button type="button" className="icon-button" aria-label="Redo visual edit" disabled={!canRedoSelection} onClick={()=>undoSelectionChange(true)}><Redo2 size={16}/></button>
            </div>}
            {!awaitingBuild && <PreviewSectionPicker sections={sections} section={section} onNavigate={navigatePreview} />}
            <div className="project-preview-devices" role="group" aria-label="Preview device">
              <button type="button" aria-label="Desktop" aria-pressed={!mobile} disabled={Boolean(textEditor)} onClick={() => { if(!media)clearSelection(); setMobile(false); }}><Monitor size={15} aria-hidden="true" /><span>Desktop</span></button>
              <button type="button" aria-label="Mobile" aria-pressed={mobile} disabled={Boolean(textEditor)} onClick={() => { if(!media)clearSelection(); setMobile(true); }}><Smartphone size={15} aria-hidden="true" /><span>Mobile</span></button>
            </div>
            <button type="button" className="icon-button project-preview-expand" aria-pressed={expanded} onClick={() => setExpanded(!expanded)} aria-label={expanded ? "Restore split view" : "Expand preview"} title={expanded ? "Restore split view" : "Expand preview"}>{expanded ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}</button>
            <ToolButton label="Website QR code" onClick={() => openTool("qr")}><QrCode size={17} aria-hidden="true" /></ToolButton>
            <button type="button" className="secondary project-select-button" aria-label={selecting ? "Select on" : "Select"} aria-pressed={selecting}
              disabled={mediaDirty || !previewReady || !previewFiles}
              data-tooltip={selecting ? "Turn element selection off" : "Select a website element"}
              onClick={toggleElementSelection}><MousePointer2 size={16} aria-hidden="true" /><span>{selecting ? "Select on" : "Select"}</span></button>
          </div>
          {(awaitingBuild || workspace.generatedVersion) && <PreviewStrip state={checks} building={!!isBuilding}
            initial={awaitingBuild ? initial.running ? "Building your first preview" : "Build paused" : undefined}
            compare={compare} stop={() => { builder.cancel(); clearInterruption(); }} />}
          <PreviewSelectionBar active={selecting && !codeActive && !media} selected={selection} hovered={hovered} templatesHost={templatesHost} onTemplatesOpen={changeTemplatesVisibility}
            templatePreviewing={Boolean(templateDraft)} onTemplatePreview={previewTemplate} onTemplatesChat={() => { setWorkspaceView("chat"); showConversation(); }}
            notice={selectionNotice} pending={selectionPending} codeDirty={codeDirty}
            editing={Boolean(textEditor)} ready={Boolean(textEditor?.ready)} onChange={applyToolbarChange} onEdit={() => beginTextEdit()} onImage={()=>openMedia({mode:"replace",target:selection})}
            onChat={draftOwner && selection && !builder.pending && !dictating && !initial.running ? () => runSelectionAction("chat") : undefined}
            onSelectParent={selectParentElement}
            onGoToSection={openSelectedSection}
            onTextControl={(command) => setTextCommand((previous) => ({ command, id: (previous?.id ?? 0) + 1 }))}
            onCancelText={cancelTextEdit} onCopy={() => runSelectionAction("copy")} onTodo={() => runSelectionAction("todo")} />
          <div id="project-preview-viewport" className="project-preview-viewport" inert={menuAnchor?.dataset.menu === "project"} data-mobile={mobile} data-selecting={selecting}
            ref={viewport} tabIndex={0} onKeyDown={(event) => {
              if (event.key === "Escape" && selecting && !mediaDirty) stopSelecting();
            }}>
            <div className="project-preview-layer project-preview-native" ref={nativePreview} hidden={!showFallback}>
              <ProjectPreview key={previewRevision} site={site} mobile={mobile} onNavigate={setSection} />
            </div>
            {awaitingBuild
              ? <BuildProgress timing={firstJob} running={initial.running} error={initial.error} retry={retryBuild} stop={initial.stop} />
              : previewFiles ? <div className="project-preview-layer project-preview-frame" inert={Boolean(templateDraft)}>
              <WebsiteFrame key={id} files={previewFiles} refreshRevision={hasSavedWebsite ? previewRevision : 0} section={section} sectionRevision={sectionRevision} mobile={mobile} preventOverscroll
                selecting={selecting} canUndoSelection={canUndoSelection} canRedoSelection={canRedoSelection} mediaPreview={mediaPreview}
                onMediaDrop={mediaBlocked || mediaDirty ? undefined : (target,file)=>openMedia({mode:"drop",target,file})} selectedPath={selection?.path} restoreScroll={selectionScroll}
                onSelection={handleFrameSelection} onNavigate={setSection}
                onPreviewReady={() => {
                  setPreviewReady(true);
                  setPreviewLoadFailed(false);
                  const now = performance.now();
                  setVerification(previous => previous?.files === previewFiles && previous.revision === previewRevision &&
                    previous.start !== undefined ? { ...previous, elapsedMs: now - previous.start } : previous);
                  freshBuild.current = undefined;
                }}
                onVerification={workspace.generatedVersion ? update => {
                  if (!update.checks) {
                    setPreviewReady(false);
                    setPreviewLoadFailed(false);
                  }
                  const start = freshBuild.current === previewFiles ? performance.now() : undefined;
                  setVerification(previous => ({ ...update, files: previewFiles, revision: previewRevision,
                    start: previous?.files === previewFiles && previous.revision === previewRevision ? previous.start : start }));
                } : undefined}
                onReport={report => setHealth({ files: previewFiles, revision: previewRevision, report })}
                onPreviewError={() => { setPreviewLoadFailed(true); setPreviewReady(false); freshBuild.current = undefined; }}
                editPath={textEditor?.path} editCaret={textEditor?.caret} textCommand={textCommand} onTextEditor={handleTextEditor} />
            </div> : showFallback
              ? <p className="project-selection-notice" data-visible="true" role="alert">The editing preview couldn’t load. Use Refresh page to try again.</p>
              : <p className="project-code-empty" role="status">Loading website preview…</p>}
          {!workspace.generatedVersion && !awaitingBuild && builder.building && builder.pending && <div className="rebuild-status">
            {builder.activity && <ChatWork activity={builder.activity} />}
            <button type="button" onClick={() => { builder.cancel(); clearInterruption(); }}>Stop build</button>
          </div>}
          {previewFiles && previewLoadFailed && <p className="project-selection-notice project-preview-error" data-visible="true" role="alert">
            The latest preview could not load. <button type="button" className="secondary" onClick={retryPreview}
              disabled={!!textEditor || selectionPending || codeDirty}>Retry preview</button>
          </p>}
            {tool === "restore" && savedView && <div className="project-preview-layer project-preview-frame project-template-preview">
            <WebsiteFrame files={savedView} section="" mobile={mobile} preventOverscroll />
            <span className="project-template-preview-label">Viewing a saved version</span>
          </div>}
          {templateDraft && <div className="project-preview-layer project-preview-frame project-template-preview" role="region" aria-label="Section preview">
              <WebsiteFrame files={templateDraft.files} section={templateDraft.section} mobile={mobile} preventOverscroll />
              <span className="project-template-preview-label">Section preview</span>
            </div>}
          </div>
        </div>
        {codeVisited && <ProjectCode key={JSON.stringify([projectStorageKey, id])} open={codeActive} actions={codeActions} name={project.name}
          storageKey={projectStorageKey ? projectStorageKey + ".code-draft." + id : null}
          savedFiles={project.websiteCode ?? (generatedPreview?.siteKey === siteKey ? generatedPreview?.files : undefined)}
          savedFolders={project.websiteFolders} favicon={project.favicon}
          failed={previewLoadFailed} onRetry={retryPreview}
          light={appearance.theme === "light"} onDirty={setCodeDirty} onPreview={showPlatformPreview}
          onSave={(websiteCode, websiteFolders) => {
            if (builder.pending || initial.running || selectionPending || textEditor) return "Finish the current edit or build, then save again.";
            const current = currentProject();
            if (current.trashed || !sameWebsiteFiles(current.websiteCode, project.websiteCode)
                || JSON.stringify(current.websiteFolders) !== JSON.stringify(project.websiteFolders)
                || (!current.websiteCode && (current.name !== project.name || JSON.stringify(current.workspace.plan) !== JSON.stringify(workspace.plan)))) {
              return "The project changed elsewhere. Download your draft before reloading.";
            }
            // Keep one automatic restore point without removing any user checkpoints.
            const checkpoints = [createCheckpoint(current, "before-code"),
              ...(current.checkpoints ?? []).filter(point => point.kind !== "before-code")];
            const updated = { ...current, websiteCode, websiteFolders, checkpoints };
            if (!saveProject(updated, { codeOnly: true }).persisted) return "Save failed. Free browser space and retry, or download your draft.";
            setStorageWarning("");
            setSelectionUndo(undefined);
            setSelectionScroll(undefined);
            setProject(updated);
          }} />}
      </section>
    </ProjectSplit>
    {compare && comparisonId === previousEdit?.id && previousEdit?.websiteCode && project.websiteCode &&
      <EditReview key={previousEdit.id} before={previousEdit.websiteCode} after={project.websiteCode}
        disabled={preventUndo} undo={undoLatestEdit} close={() => setComparisonId(undefined)} />}
    {tool === "restore" ? <RestorePoints project={project} storageKey={draftOwner ? projectStorageKey : undefined} onPreview={point=>setSavedView(point.websiteCode ?? undefined)} anchor={workspaceToolbar} name={project.name} platforms={platformNames.join(", ")} checkpoints={project.checkpoints ?? []} onSave={saveCheckpoint} onRestore={restoreCheckpoint} onDelete={deleteCheckpoint} onClose={() => {setSavedView(undefined);setTool(undefined);}} />
      : tool === "knowledge-notes" ? <ProjectKnowledge anchor={workspaceToolbar} project={project} onProjectsChange={(projects) => {
        const updated = projects.find((entry) => entry.id === id);
        if (updated) syncDrawerData({ knowledge: updated.knowledge });
      }} onClose={() => setTool(undefined)} />
      : tool === "audit" ? audit && <AuditReport anchor={workspaceToolbar} name={project.name} results={audit} onChecklist={openChecklist} onClose={() => setTool(undefined)} />
      : tool === "settings" ? settingsAnchor && <ProjectSettings anchor={settingsAnchor} preferences={preferences} onPreference={changePreference} {...appearanceSettings}
        memory={Boolean(project.knowledge?.enabled)} onMemory={(enabled) => editKnowledge((knowledge) => ({ ...knowledge, enabled }))}
        canClear={workspace.turns.length > 0} onClear={clearConversation} onClose={() => setTool(undefined)} />
      : tool === "team" ? <ProjectTeam project={project} user={draftOwner} blocked={!!(builder.pending || initial.running || storageWarning || codeDirty || selectionPending || textEditor)}
        onRevision={version => {
          const current = currentProject();
          const prior = current.teamCopy;
          if (!prior || prior.id !== project.teamCopy?.id || prior.version !== project.teamCopy.version ||
            !sameWebsiteFiles(current.websiteCode, project.websiteCode) || current.trashed) return false;
          return updateProject({ ...current, teamCopy: { id: prior.id, version } });
        }} anchor={accessAnchor} onClose={() => setTool(undefined)} onShare={() => setTool("share")} />
      : isWorkspaceSettingsTool(tool) ? <ProjectWorkspaceSettings key={tool} initialPage={workspaceSettingsEntry(id)?.section ?? tool}
        projectId={id} projectStack={{ id, onSaved: syncBuildSettings }}
        addKnowledge={tool === "knowledge" && startAddingSettingsItem} addSkill={tool === "skills" && startAddingSettingsItem}
        appearance={appearanceSettings} dialog={toolDialog} githubPanel={toolPanelProps}
        onBack={backFromWorkspaceSettings} onPageChange={rememberWorkspaceSettingsSection} />
      : tool && <ProjectToolsPanel key={`${id}-${tool}`} {...toolPanelProps} tool={tool} dialog={toolDialog} shareAnchor={accessAnchor}
        headerAnchor={headerAnchor?.dataset.projectHeaderTool === headerTool ? headerAnchor : undefined} onClose={() => setTool(undefined)} />}
    {storeOpen && <StoreSetup anchor={workspaceToolbar} initial={project.catalogue} onClose={()=>setStoreOpen(false)}
      onSave={catalogue=>{
        const current=currentProject();
        if(JSON.stringify(current.catalogue)!==JSON.stringify(project.catalogue)) return false;
        return updateProject({...current,catalogue});
      }}
      onDraft={brief=>{setStoreOpen(false); setWorkspaceView("chat");showConversation();setIntent("build");
        setMessage(current=>[current,brief].filter(Boolean).join("\n").slice(0,4000));}}/>}
    {menuAnchor && <EditorTools anchor={menuAnchor} onClose={closeEditorMenu} onAction={selectEditorAction} onAudit={runAudit}
      attention={needsAttention} awaitingBuild={awaitingBuild} published={Boolean(project.publishedSite)} codeActive={codeActive} />}
    <ControlTooltips />
  </div>;
}
