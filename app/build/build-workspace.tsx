"use client";

import { buildPlan, originalRequest, recentChat } from "./ai";
import { startInitialBuild } from "./initial-build";
import { ChatWork } from "./chat-work";
import { VisualReference } from "./visual-reference";
import { readHomeDraft } from "../home/draft";
import { useBuilder } from "./use-builder";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cleaningBrief, cleaningFiles } from "./examples/cleaning";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import DeploymentSettings from "../settings/deployment/deployment-settings";
import { isDeploymentTarget, readDeploymentTarget } from "../settings/deployment/preferences";
import KnowledgeSettings from "../settings/knowledge/knowledge-settings";
import { isSettingsPage, settingsPageLabels, settingsPageTitle } from "../settings/settings-pages";
import type { SettingsPage } from "../settings/settings-pages";
import type { SupportTopic } from "../settings/about-data";
import { SettingsLink, SettingsNavigation, useSettingsNavigation } from "../settings/settings-navigation";
import AdditionalWorkspaceSettings from "../settings/additional-workspace-settings";
import SkillsSettings from "../settings/skills/skills-settings";
import StacksSettings from "../settings/stacks/stacks-settings";
import type { ProjectStackSelection } from "../settings/stacks/stacks-settings";
import { loadStackPreferences } from "../settings/stacks/preferences";
import { useWorkspaceProfile } from "../settings/use-workspace-profile";
import { WorkspaceProfile } from "../settings/workspace-settings";
import "../settings/settings-focus.css";
import Appearance, { useAppearance } from "./appearance";
import MicrophoneControls, { useDictation } from "./microphone-controls";
import { captureBriefImage, readBriefImage, referencePhotoLimit } from "./brief-images";
import type { BriefImage } from "./brief-images";
import { briefLimit, joinBrief, joinDictation, readBriefText } from "./brief-text";
import SmartReview, { useSmartReview } from "./smart-review";
import SmartHints from "./smart-hints";
import DemoChat, { formatPlan, isPlanTurn, makeDemoTurn } from "./demo-chat";
import DraftHistory from "./draft-history";
import { DraftHeader } from "./draft-header";
import { decodeDraft, encodeDraft, suggestProjectName } from "./draft-title";
import type { DraftFeedback, ReplyStage } from "./draft-message";
import type { ChatTurn, DemoTurn } from "./demo-chat";
import { conversationReply } from "./project-smart-assistant";
import { useProjectChatPreferences } from "../settings/chat-preferences";
import ControlTooltips from "./control-tooltips";
import ProfileMenu from "./profile-menu";
import { Library, Starters, defaultListing, projectListing, type Shelf, isLibraryShelf } from "./library";
import { ProjectSearch } from "./project-search";
import { readMode } from "./chat-state";
import { IntentPicker, type Intent } from "./intent";
import { BuildUsage, type Usage } from "./build-usage";
import "./build-entry.css";
import ProjectBackupControls from "./project-backup-controls";
import { activeKnowledgeNotes } from "./knowledge";
import { useProjectStorage } from "./project-scope";
import { repositoryChanged } from "../github/repository-url";
import { planOptions, targets, toggleTargetSelection } from "./project-data";
import type { PlanMode, Project, Target } from "./project-data";
import { SharedProjects } from "./shared-projects";
import { useSettingsTarget } from "../settings/use-settings-target";
import { ensureProjectWorkspace } from "./project-workspace";
import { addWorkspaceNotice } from "./workspace-notices";
import { useWorkspaceNotifications } from "../settings/use-workspace-notifications";
import { workspaceNoticeDetail, workspaceNoticeLink } from "../settings/notification-settings";
import BuildNavigation, { type Picker, tools } from "./build-navigation";
import ResourcePicker from "./resource-picker";
import StartPicker from "./start-picker";
import {
  Activity, ArrowLeft, ArrowUp, Bell, BookOpen, Bot, Camera, Check, ChevronRight, CircleHelp, CodeXml, CreditCard,
  GitBranch, Globe2, Grid2X2, Hand, Headphones, ImageIcon, Info,
  ListChecks, MessageSquare, Monitor, Palette, Paperclip, Plus, Rocket, ScrollText, Settings, ShieldCheck, Sparkles, Square, Undo2, UserRound, Users, X, Zap,
} from "lucide-react";

const panelActions = [
  { id: "activity", label: "Activity", icon: Activity },
  { id: "help", label: "Help", icon: CircleHelp },
  { id: "messages", label: "Messages", icon: MessageSquare },
  { id: "notifications", label: "Notifications", icon: Bell },
] as const;
type Panel = typeof panelActions[number]["id"];
const helpGuides = [
  { title: "Getting started", text: "When signed in, choose Build beside the arrow to start a project, Plan to review the steps, or Ask for advice. Find closed drafts in Messages under Draft history." },
  { title: "Preview your project", text: "Open a web project. Switch between Desktop and Mobile or expand the preview from its toolbar." },
  { title: "Publish a website", text: "Open a web project and select Publish. Choose Publish preview to create a website link you can copy and share." },
];
const settingsIcons = {
  profile: UserRound, team: Users, security: ShieldCheck, sessions: Monitor, audit: ScrollText, appearance: Palette,
  notifications: Bell, support: Headphones, privacy: Hand, legal: ScrollText,
  knowledge: BookOpen, skills: ScrollText, stacks: CodeXml, connectors: Grid2X2, deployment: Rocket,
  "source-control": GitBranch, region: Globe2, billing: CreditCard, plans: Zap, about: Info,
};
const settingsPages = (Object.keys(settingsPageLabels) as SettingsPage[]).map((id) => ({ id, label: settingsPageLabels[id], icon: settingsIcons[id] }));
type DraftContext = { index: number; kind: "follow" } | { index: number; kind: "restore"; previous: string };
type SavedDraft = {
  name?: string;
  intent?: Intent;
  turns: ChatTurn[];
  prompt?: string;
  images?: BriefImage[];
  missingPhotos?: number;
  chatOpen?: boolean;
  platforms?: Target[];
  mode?: PlanMode | null;
  feedback?: Record<number, DraftFeedback>;
  context?: DraftContext;
  contextPrompt?: string; // Older drafts saved only the text of an edit or follow-up.
};
type BuildChat = SavedDraft & { open: boolean; closedDrafts?: SavedDraft[] };
const sidebarKey = "usebydev.sidebar";
const imageLimit = referencePhotoLimit;
export default function StandaloneBuildWorkspace({ initialSettingsPage, knowledgeProjectId, addKnowledge }: {
  initialSettingsPage?: SettingsPage;
  knowledgeProjectId?: string;
  addKnowledge?: boolean;
}) {
  const appearance = useAppearance();
  return <BuildWorkspace initialSettingsPage={initialSettingsPage} appearance={appearance}
    settingsProjectId={knowledgeProjectId} addKnowledge={addKnowledge} />;
}

export function BuildWorkspace({ initialSettingsPage, appearance, projectStack, onReturnToProject, onSettingsPageChange, onManageGitHub, settingsProjectId, addKnowledge = false, addSkill = false }: {
  initialSettingsPage?: SettingsPage;
  appearance: ReturnType<typeof useAppearance>;
  projectStack?: ProjectStackSelection;
  onReturnToProject?: () => void;
  onSettingsPageChange?: (page: SettingsPage) => void;
  onManageGitHub?: () => void;
  settingsProjectId?: string;
  addKnowledge?: boolean;
  addSkill?: boolean;
}) {
  const store = useProjectStorage();
  const { loadProjects, saveProject, projectStorageKey, userId } = store;
  const opening = useRef(false);
  const [navigating, setNavigating] = useState(false);
  // Plan text can contain private workspace notes, including in closed drafts.
  const demoChatKey = projectStorageKey && "usebydev.demo-chat.v2." + projectStorageKey;
  const unsavedBriefKey = projectStorageKey && "usebydev.unsaved-brief.v2." + projectStorageKey;
  const router = useRouter();
  const pathname = usePathname();
  const [view, setActiveView] = useState<Shelf | "Build">("Build");
  const [listingOptions, changeListing] = useState(defaultListing);
  const [picker, setPicker] = useState<Picker>();
  const [projectQuery, searchProjects] = useState("");
  const shelf = view==="Build" ? "My projects" : view;
  const libraryTitle = isLibraryShelf(shelf) ? "My projects" : shelf;
  const sharedButton = useRef<HTMLButtonElement>(null);
  const viewport = useRef<HTMLElement>(null);
  const nextFocus = useRef(0);
  const [editingNext, setEditingNext]=useState(false);
  const [chosenMode,chooseMode]=useState<Intent>();
  const [selectedTargets, setSelectedTargets] = useState<Target[]>([]);
  const [briefRestored, setBriefRestored] = useState(false);
  const restoredDraft = useRef(false);
  const [draftName, setDraftName] = useState("");
  const [saveFailed, setSaveFailed] = useState(false);
  const [chatSaveFailed, setChatSaveFailed] = useState(false);
  const [saveAttempt, retrySave] = useState(0);
  const [planMode, setPlanMode] = useState<PlanMode | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [closedDrafts, setClosedDrafts] = useState<SavedDraft[]>([]);
  const [showDrafts, setShowDrafts] = useState(false);
  const submitLock = useRef(false);
  const [replyStage, setReplyStage] = useState<ReplyStage>();
  const [feedback, setFeedback] = useState<Record<number, DraftFeedback>>({});
  const [draftContext, setDraftContext] = useState<DraftContext>();
  const { preferences } = useProjectChatPreferences();
  const [attachmentError, setAttachmentError] = useState("");
  const [pastedBrief, setPastedBrief] = useState("");
  const [showBriefFiles, setShowBriefFiles] = useState(false);
  const [briefImages, setBriefImages] = useState<BriefImage[]>([]);
  const [reference, setReference] = useState<BriefImage>();
  const selectedPhoto = briefImages.find(photo => photo === reference);
  const [missingPhotos, setMissingPhotos] = useState(0);
  const [readingBrief, setReadingBrief] = useState(false);
  const [usage, setUsage] = useState<Usage>();
  const [usageStatus, setUsageStatus] = useState<"checking" | "ready" | "failed">("checking");
  const [starter, setStarter] = useState<string>();
  const starterChoice = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!starter || !starterChoice.current) return;
    starterChoice.current.querySelector("button")?.focus({ preventScroll: true });
    starterChoice.current.scrollIntoView({ block: "nearest" });
  }, [starter]);
  const [addingImages, setAddingImages] = useState(false);
  const dictation = useDictation();
  const { active: dictating, preview: spokenPreview } = dictation;
  const [loadedProjects, setProjects] = useState<Project[]>();
  const [projectsUnreadable, setProjectsUnreadable] = useState(false);
  const [projectSettingsPage, setProjectSettingsPage] = useState(initialSettingsPage);
  const [projectSupportTopic, setProjectSupportTopic] = useState<SupportTopic>();
  const routeSection = pathname.startsWith("/settings/") ? pathname.split("/")[2] : undefined;
  const settingsPage = onReturnToProject ? projectSettingsPage : isSettingsPage(routeSection) ? routeSection : undefined;
  const [panel, setPanel] = useState<Panel | null>(null);
  const notifications = useWorkspaceNotifications();
  const publishNotifications = notifications.publishAlerts;
  const profile = useWorkspaceProfile(settingsPage === "profile" || settingsPage === "security");
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [mobileLayout, setMobileLayout] = useState(false);
  const [animateSidebar, setAnimateSidebar] = useState(false);
  const [error, setError] = useState("");
  const briefFile = useRef<HTMLInputElement>(null);
  const photoFiles = useRef<HTMLInputElement>(null);
  const importMenu = useRef<HTMLDetailsElement>(null);
  const composerFooter = useRef<HTMLDivElement>(null);
  const settingsButton = useRef<HTMLElement>(null);
  const settingsBack = useRef<HTMLButtonElement>(null);
  const sidebarToggle = useRef<HTMLButtonElement>(null);
  const headerPanel = useRef<HTMLDivElement>(null);
  const headerPanelTrigger = useRef<HTMLButtonElement>(null);
  const { workspace, navigate } = useSettingsNavigation(settingsPage);
  const smart = useSmartReview(Boolean(settingsPage) || dictating || addingImages);
  const showingHints = smart.hints.length > 0;
  const { prompt, setPrompt, composer } = smart;
  const visibleBrief = joinDictation(prompt, spokenPreview);
  const overLimit = visibleBrief.length > briefLimit;
  const hasInput = Boolean(draftName.trim() || prompt.trim()) || briefImages.length > 0 || missingPhotos > 0;
  const sidebarOpen = mobileLayout ? mobileSidebar : !sidebarHidden;
  // Direct links from Help and Settings should open the full library, including recovery tools.
  useLayoutEffect(() => {
    if (settingsPage || pathname !== "/build") return;
    function revealLibrary() {
      if (!["#build-projects", "#project-backups"].includes(window.location.hash)) return;
      setActiveView("My projects");
      changeListing(defaultListing);
      searchProjects("");
    }
    revealLibrary();
    window.addEventListener("hashchange", revealLibrary);
    return () => window.removeEventListener("hashchange", revealLibrary);
  }, [settingsPage, pathname]);
  useSettingsTarget("projects", !!loadedProjects && !settingsPage && pathname === "/build");
  const sidebarAction = sidebarOpen ? "Close sidebar" : "Open sidebar";
  const linkedProject = loadedProjects?.find(({ id }) => id === settingsProjectId);

  useEffect(() => {
    if (!onReturnToProject) document.title = settingsPage ? settingsPageTitle(settingsPage) : "Build · usebydev.com";
  }, [onReturnToProject, settingsPage]);

  useEffect(() => {
    const viewport = window.matchMedia("(max-width: 760px)");
    function updateLayout() {
      setMobileLayout(viewport.matches);
      if (!viewport.matches) setMobileSidebar(false);
    }
    updateLayout();
    viewport.addEventListener("change", updateLayout);
    try {
      if (!initialSettingsPage) setSidebarHidden(localStorage.getItem(sidebarKey) === "collapsed");
    } catch {
      // Keep the sidebar open if browser storage is unavailable.
    }
    return () => viewport.removeEventListener("change", updateLayout);
  }, [initialSettingsPage]);

  function refreshProjects() {
    const stored = loadProjects();
    setProjects(stored.projects);
    setProjectsUnreadable(!stored.persisted);
    const failure = "Saved drafts could not be loaded from this browser.";
    setError(previous => !stored.persisted ? failure : previous === failure ? "" : previous);
  }

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key === projectStorageKey || event.key === null) refreshProjects();
    }
    refreshProjects();
    window.addEventListener("storage", handleStorage);
    window.addEventListener(repositoryChanged, refreshProjects);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(repositoryChanged, refreshProjects);
    };
  }, []);

  useLayoutEffect(() => {
    // Layout effects can reconnect after a suspended view. In-memory images are still attached.
    if (restoredDraft.current) return;
    restoredDraft.current = true;
    try {
      const saved = unsavedBriefKey && localStorage.getItem(unsavedBriefKey);
      if (saved) {
        const draft = decodeDraft(saved);
        setPrompt(current => current || draft.prompt);
        setDraftName(draft.name);
      }
    } catch {
      // The composer remains editable when browser storage is unavailable.
    }
    try {
      const saved = demoChatKey && sessionStorage.getItem(demoChatKey);
      if (saved) {
        const chat: BuildChat = JSON.parse(saved);
        chooseMode(readMode(chat.intent));
        if (typeof chat.prompt === "string") {
          setPrompt(chat.prompt);
          setDraftName(typeof chat.name === "string" ? chat.name.slice(0, 120) : "");
        }
        if (Number.isInteger(chat.missingPhotos)) setMissingPhotos(chat.missingPhotos ?? 0);
        if (Array.isArray(chat.closedDrafts)) {
          setClosedDrafts(chat.closedDrafts.filter((item) => Array.isArray(item?.turns) &&
            (item.turns.length || item.missingPhotos || (typeof item.name === "string" && item.name.trim()) || (typeof item.prompt === "string" && item.prompt.trim()))));
        }
        if (Array.isArray(chat.turns) && chat.turns.length && !chat.open) {
          // Older versions hid a closed conversation but left its turns active.
          setClosedDrafts(previous => [{ turns: chat.turns, chatOpen: true, intent: chat.intent }, ...previous]);
        } else if (Array.isArray(chat.turns)) {
          setChatTurns(chat.turns);
          if (chat.feedback) setFeedback(chat.feedback);
          if (chat.context && chat.turns[chat.context.index]) setDraftContext(chat.context);
          if (chat.open) setChatOpen(true);
          if (Array.isArray(chat.platforms)) {
            setSelectedTargets(chat.platforms.filter((id) => targets.some((target) => target.id === id)));
          }
          if (planOptions.some(({ id }) => id === chat.mode)) setPlanMode(chat.mode);
        }
      }
    } catch {
      // A new chat still works if the previous session cannot be restored.
    }
    setBriefRestored(true);
  }, []);

  useLayoutEffect(() => {
    if (!briefRestored || !unsavedBriefKey) return;
    try {
      if (prompt || draftName) localStorage.setItem(unsavedBriefKey, encodeDraft(prompt, draftName));
      else localStorage.removeItem(unsavedBriefKey);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, [briefRestored, prompt, draftName, unsavedBriefKey, saveAttempt]);

  useLayoutEffect(() => {
    if (!briefRestored || !demoChatKey) return;
    try {
      // Keep reference photos in memory, out of the tab's limited text storage.
      const chat: BuildChat = {
        turns: chatTurns, open: chatOpen, intent: chosenMode, prompt, name: draftName,
        missingPhotos: missingPhotos + briefImages.length,
        closedDrafts: closedDrafts.map(({ images, ...draft }) => ({
          ...draft, missingPhotos: (draft.missingPhotos ?? 0) + (images?.length ?? 0),
        })),
      };
      if (chatTurns.length || hasInput || selectedTargets.length || planMode) {
        chat.platforms = selectedTargets;
        chat.mode = planMode;
        chat.feedback = feedback;
        chat.context = draftContext;
      }
      sessionStorage.setItem(demoChatKey, JSON.stringify(chat));
      setChatSaveFailed(false);
    } catch {
      setChatSaveFailed(true);
    }
  }, [briefRestored, demoChatKey, prompt, draftName, saveAttempt, briefImages.length, missingPhotos, chatTurns, closedDrafts, chatOpen, hasInput, selectedTargets, planMode, feedback, draftContext, chosenMode]);

  // Restore account state first so an incoming idea can preserve the current draft in Messages.
  useLayoutEffect(() => {
    if (!briefRestored || !userId || pathname !== "/build" || onReturnToProject) return;
    const draft = readHomeDraft(true);
    if (!draft) return;
    if (hasInput || chatTurns.length) switchDraft();
    chooseMode("build");
    setSelectedTargets(draft.target ? [draft.target] : []);
    setPrompt(draft.starter ? joinBrief(draft.starter, draft.prompt) : draft.prompt);
  }, [briefRestored, userId, pathname, onReturnToProject]);

  useLayoutEffect(() => {
    const field = composer.current;
    if (!field || settingsPage || chatOpen) return;
    const updateOverflow = () => field.toggleAttribute("data-scrollable", field.scrollHeight > field.clientHeight);
    updateOverflow();
    const observer = new ResizeObserver(updateOverflow);
    observer.observe(field);
    return () => observer.disconnect();
  }, [visibleBrief, settingsPage, chatOpen]);

  useLayoutEffect(() => {
    const field = composer.current;
    if (spokenPreview && field) field.scrollTop = field.scrollHeight;
  }, [spokenPreview]);

  useEffect(() => {
    function close(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]")) {
        if (window.matchMedia("(max-width: 760px)").matches && document.getElementById("workspace-sidebar")?.contains(document.activeElement))
          requestAnimationFrame(()=>sidebarToggle.current?.focus({preventScroll:true}));
        if (headerPanel.current?.contains(document.activeElement)) headerPanelTrigger.current?.focus();
        setPanel(null);
        setMobileSidebar(false);
      }
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  useEffect(() => {
    if (panel) headerPanel.current?.focus({ preventScroll: true });
  }, [panel]);

  useEffect(() => {
    function closeOutsideMenu(event: Event) {
      const menu = composerFooter.current?.querySelector<HTMLDetailsElement>('details[name="builder-tools"][open]');
      if (menu && !event.composedPath().includes(menu)) menu.open = false;
    }

    document.addEventListener("pointerdown", closeOutsideMenu, true);
    document.addEventListener("focusin", closeOutsideMenu);
    return () => {
      document.removeEventListener("pointerdown", closeOutsideMenu, true);
      document.removeEventListener("focusin", closeOutsideMenu);
    };
  }, []);

  function updateSidebar(hidden: boolean) {
    setAnimateSidebar(true);
    setSidebarHidden(hidden);
    try {
      localStorage.setItem(sidebarKey, hidden ? "collapsed" : "open");
    } catch {
      // The toggle still works for this visit.
    }
  }

  useLayoutEffect(() => {
    if (settingsPage || !mobileLayout) return;
    if (mobileSidebar) document.querySelector<HTMLElement>("#workspace-sidebar .rail-heading button")?.focus({preventScroll:true});
  },[settingsPage, mobileLayout, mobileSidebar]);

  function toggleSidebar() {
    if (!mobileLayout) {
      updateSidebar(!sidebarHidden);
      return;
    }
    setAnimateSidebar(true);
    setMobileSidebar((open) => !open);
  }

  function showBuild() {
    setPanel(null);
    setMobileSidebar(false);
  }

  useEffect(()=>()=>cancelAnimationFrame(nextFocus.current),[]);

  function setView(name: Shelf | "Build") {
    if (name !== view && !(view === "Build" && name === "My projects")) {
      changeListing(defaultListing);
      searchProjects("");
    }
    setActiveView(name);
  }

  function visit(name: Shelf | "Build", keepQuery = false) {
    if (!keepQuery) searchProjects("");
    setView(name);
    showBuild();
    cancelAnimationFrame(nextFocus.current);
    nextFocus.current = requestAnimationFrame(() => {
      const main=viewport.current;
      if (!main) return;
      main.scrollTop=0;
      if (!document.activeElement?.matches(".project-search input")) main.focus({preventScroll:true});
    });
  }

  function openPicker(name: Picker) {
    closeImportMenu();
    if (mobileSidebar) sidebarToggle.current?.focus({preventScroll:true});
    else if (importMenu.current?.contains(document.activeElement)) importMenu.current.querySelector("summary")?.focus({preventScroll:true});
    showBuild();
    setPicker(name);
  }

  function closePicker() {
    setPicker(undefined);
    if (mobileLayout) requestAnimationFrame(()=>sidebarToggle.current?.focus({preventScroll:true}));
  }

  function insertResource(text: string, photo?: BriefImage) {
    if (composerBusy) return "Wait for the current request to finish.";
    const alreadyAdded = prompt.trim()===text || prompt.endsWith("\n\n"+text);
    const next = text && !alreadyAdded ? joinBrief(prompt,text) : prompt;
    if (next.length > briefLimit) return "Shorten the combined brief by " + (next.length-briefLimit) + " characters. Your draft is unchanged.";
    const attach = photo && !briefImages.some(item=>item.src===photo.src);
    if (attach && briefImages.length>=imageLimit) return "Remove a photo before adding another.";
    if (attach) {
      setBriefImages(images=>[...images,photo]);
      setMissingPhotos(n=>Math.max(0,n-1));
    }
    setPicker(undefined);
    setStarter(undefined);
    setAttachmentError("");
    setPrompt(next);
    setView("Build");
    requestAnimationFrame(()=>composer.current?.focus());
    return "";
  }

  function openSettingsPage(page: SettingsPage, followLink = false, topic?: SupportTopic) {
    setMobileSidebar(false);
    navigate(page, mobileSidebar, () => {
      if (onReturnToProject) {
        if (page === "source-control") refreshProjects();
        setProjectSupportTopic(topic);
        setProjectSettingsPage(page);
        onSettingsPageChange?.(page);
      } else {
        const nextPath = `/settings/${page}`;
        const openedFromBuild = !settingsPage || window.history.state?.usebydevBuildSettings === true;
        const billingLink = followLink && (
          (settingsPage === "plans" && page === "billing") ||
          (settingsPage === "billing" && page === "plans")
        );
        // Browser Back follows cross-links. Back to Build returns all the
        // way to the original composer, even after following several links.
        const fromBuild = openedFromBuild && settingsPage ? window.history.state?.buildSteps ?? 1 : 0;
        const state = { usebydevBuildSettings: openedFromBuild, buildSteps: fromBuild };
        if (!settingsPage || billingLink || (followLink && settingsPage === "about")) {
          window.history.pushState({ ...state, buildSteps: fromBuild + 1, supportTopic: topic }, "", nextPath);
        } else if (followLink && settingsPage === "connectors" && page === "source-control") {
          window.history.pushState({ usebydevBuildSettings: true, buildSteps: fromBuild + 1 }, "", nextPath);
        } else window.history.replaceState(state, "", nextPath);
        setPanel(null);
      }
    });
  }

  function openSettings() {
    updateSidebar(false);
    openSettingsPage("profile");
    setPanel(null);
    requestAnimationFrame(() => (mobileLayout ? sidebarToggle.current : settingsBack.current)?.focus({ preventScroll: true }));
  }

  function closeSettings() {
    showBuild();
    if (window.history.state?.usebydevBuildSettings === true) window.history.go(-(window.history.state.buildSteps || 1));
    else router.push(linkedProject ? `/projects/${encodeURIComponent(linkedProject.id)}` : "/build");
    requestAnimationFrame(() => (mobileLayout ? sidebarToggle.current : settingsButton.current)?.focus({ preventScroll: true }));
  }

  function newProject(template?: string) {
    if (composerBusy) return "Wait for the current request to finish.";
    showBuild();
    setView("Build");
    setPicker(undefined);
    switchDraft();
    if (template) {
      setSelectedTargets(["web"]);
      setPrompt(template);
    }
    requestAnimationFrame(() => composer.current?.focus());
    return "";
  }

  function appendBrief(text: string, focus = true, join = joinBrief) {
    setStarter(undefined);
    setAttachmentError("");
    setPrompt((current) => join(current, text));
    if (focus) composer.current?.focus({ preventScroll: true });
  }

  function pickStarter(text: string, action?: "add" | "replace") {
    if (composerBusy) return;
    if (prompt.includes(text)) {
      setStarter(undefined);
      composer.current?.focus();
      return;
    }
    if (prompt.trim() && !action) {
      setStarter(text);
      return;
    }
    if (!selectedTargets.length) setSelectedTargets(["web"]);
    if (action === "replace") {
      setStarter(undefined);
      setAttachmentError("");
      setPrompt(text);
      composer.current?.focus();
    } else appendBrief(text);
  }

  function closeImportMenu() {
    if (importMenu.current) importMenu.current.open = false;
  }

  async function importBrief(file: File | undefined) {
    if (!file || composerBusy) return;
    setReadingBrief(true);
    setAttachmentError("");
    try {
      const text = await readBriefText(file);
      closeImportMenu();
      appendBrief(text);
    } catch (error) {
      closeImportMenu();
      setAttachmentError(error instanceof Error ? error.message : "The brief could not be read.");
    } finally {
      setReadingBrief(false);
    }
  }

  async function importPhotos(files: File[]) {
    if (!files.length || composerBusy) return;
    closeImportMenu();
    setAddingImages(true);
    setAttachmentError("");
    const remaining = imageLimit - briefImages.length;
    try {
      const results = await Promise.allSettled(files.slice(0, remaining).map(readBriefImage));
      const images = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      setBriefImages((current) => [...current, ...images]);
      setMissingPhotos(count => Math.max(0, count - images.length));
      if (images.length !== results.length) setAttachmentError("Some images could not be opened.");
      else if (files.length > remaining) setAttachmentError(`You can add up to ${imageLimit} images per draft.`);
      composer.current?.focus();
    } finally {
      setAddingImages(false);
    }
  }

  async function addScreenshot() {
    if (composerBusy || briefImages.length >= imageLimit) return;
    if (!navigator.mediaDevices?.getDisplayMedia) {
      photoFiles.current?.click();
      return;
    }
    closeImportMenu();
    setAddingImages(true);
    setAttachmentError("");
    try {
      const screenshot = await captureBriefImage();
      setBriefImages((current) => [...current, screenshot]);
      setMissingPhotos(count => Math.max(0, count - 1));
      composer.current?.focus();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "NotAllowedError")) {
        setAttachmentError("Couldn’t capture a screenshot. You can attach a saved screenshot under Photos.");
      }
    } finally {
      setAddingImages(false);
    }
  }

  function toggleTarget(id: Target) {
    if (!composerBusy) changePlanOptions(toggleTargetSelection(selectedTargets, id), planMode);
  }

  function createCleaningDemo() {
    const project = ensureProjectWorkspace({
      id: crypto.randomUUID(),
      name: "Brightnest Cleaning",
      prompt: cleaningBrief,
      target: "web",
      targets: ["web"],
      deploymentTarget: readDeploymentTarget(projectStorageKey).value,
      stackPreferences: loadStackPreferences(projectStorageKey),
      websiteCode: cleaningFiles,
    });
    const saved = saveProject(project, { create: true });
    setProjects(saved.projects);
    setError(saved.persisted ? "" : "Browser storage is unavailable. This demo will last until you reload.");
    router.push(`/projects/${project.id}`);
  }

  function createProject(description: string, plan?: DemoTurn) {
    const brief = description.trim();
    if (!brief || !canRun || opening.current) return;
    opening.current = true;
    setNavigating(true);
    const platforms: Target[] = selectedTargets.length ? selectedTargets : ["web"];
    const project: Project = {
      id: crypto.randomUUID(),
      name: draftName.trim() || suggestProjectName(plan?.brief ?? brief),
      prompt: brief,
      target: platforms[0],
      targets: platforms,
      deploymentTarget: !platforms.includes("web") ? undefined
        : isDeploymentTarget(plan?.deploymentTarget) ? plan.deploymentTarget : readDeploymentTarget(projectStorageKey).value,
      stackPreferences: plan?.stackPreferences ?? loadStackPreferences(projectStorageKey),
      ...(briefImages.length && { images: briefImages }),
      ...(planMode && { planMode }),
    };
    // Keep the full plan and the customer's last instruction in separate bounded fields.
    const followUp = userId && plan && brief !== plan.brief;
    const initialPlan = followUp ? { ...plan, question: brief, createdAt: new Date().toISOString() } : plan ?? (userId ? {
      question: brief, brief, revision: 0, createdAt: new Date().toISOString(),
      sections: [{ title: "Project brief", items: [brief] }],
      deploymentTarget: project.deploymentTarget, stackPreferences: project.stackPreferences,
    } : undefined);
    const turns = userId && chatTurns.length && initialPlan
      ? (plan && !followUp ? chatTurns : [...chatTurns, initialPlan])
      : plan ? chatTurns : undefined;
    const prepared = ensureProjectWorkspace(project, initialPlan, turns, projectStorageKey);
    if (userId) {
      prepared.awaitingBuild = true;
      if (draftName.trim()) prepared.keepBuildName = true;
    }
    const saved = saveProject(prepared, { create: true });
    if (userId) startInitialBuild(store, prepared, selectedPhoto?.src);
    setError(saved.persisted ? "" : "Browser storage is unavailable. This project will last until you reload.");
    if (saved.persisted) {
      setPrompt("");
      setDraftName("");
      setDraftContext(undefined);
      setChatTurns([]);
      setFeedback({});
      setSelectedTargets([]);
      setPlanMode(null);
      chooseMode(undefined);
      setChatOpen(false);
      setReference(undefined);
      setBriefImages([]);
      setAttachmentError("");
      setStarter(undefined);
    }
    setProjects(saved.projects);
    addWorkspaceNotice(notifications.scope, { topic: "projects", title: "Project draft created", detail: project.name, projectId: project.id }, "generationSound");
    router.push(`/projects/${encodeURIComponent(project.id)}`);
  }

  const inSettings = Boolean(settingsPage);

  useLayoutEffect(() => {
    const footer = composerFooter.current;
    const viewport = footer?.closest(".build");
    if (!footer || !viewport) return;

    function sizeBuildMenu() {
      const panel = footer.querySelector<HTMLElement>(".composer-menu[open] > :is(.composer-menu-panel, .platform-options)");
      if (!panel) return;
      const bounds = viewport.getBoundingClientRect();
      if (panel.matches(".mic-panel") && panel.offsetParent) {
        // Keep the microphone panel clear of the recent projects action.
        const form = panel.offsetParent;
        const button = panel.parentElement.getBoundingClientRect();
        const bar = footer.getBoundingClientRect();
        const action = viewport.querySelector(".projects-heading .view-all")?.getBoundingClientRect();
        const end = action ? Math.min(button.right, action.left - 8) : button.right;
        const right = end - panel.offsetWidth >= bar.left ? end : Math.max(bar.right, bar.left + panel.offsetWidth);
        const origin = form.getBoundingClientRect().left + form.clientLeft;
        panel.style.right = `${Math.max(0, origin + form.clientWidth - right)}px`;
      }
      const form = footer.closest("form")!.getBoundingClientRect();
      const visible = window.visualViewport;
      const top = Math.max(bounds.top, visible?.offsetTop ?? 0);
      const bottom = Math.min(bounds.bottom, visible ? visible.offsetTop + visible.height : window.innerHeight);
      const above = Math.floor(footer.getBoundingClientRect().top - top - 14);
      const below = Math.floor(bottom - form.bottom - 14);
      const up = below < Math.min(panel.scrollHeight + 2, 280) && above > below;
      panel.toggleAttribute("data-up", up);
      if (up) panel.style.bottom = `${form.bottom - footer.getBoundingClientRect().top + 6}px`;
      else panel.style.removeProperty("bottom");
      panel.style.setProperty("--menu-room", `${Math.max(60, up ? above : below)}px`);
      if (!panel.dataset.placed) panel.scrollTop = 0;
      panel.dataset.placed = "true";
    }

    // Native toggle events can arrive one paint after the menu first appears.
    const menus = new MutationObserver(records => {
      for (const record of records) {
        if (record.attributeName === "open" && record.target instanceof HTMLDetailsElement) {
          const list = record.target.querySelector<HTMLElement>(".composer-menu-panel, .platform-options");
          if (list) delete list.dataset.placed;
        }
      }
      sizeBuildMenu();
    });
    menus.observe(footer, { subtree: true, attributes: true, attributeFilter: ["open", "hidden"] });
    const layout = new ResizeObserver(sizeBuildMenu);
    layout.observe(viewport);
    layout.observe(footer.closest("form"));
    window.visualViewport?.addEventListener("resize", sizeBuildMenu);
    return () => {
      window.visualViewport?.removeEventListener("resize", sizeBuildMenu);
      menus.disconnect();
      layout.disconnect();
    };
  }, [inSettings]);
  const workspaceBack = inSettings ? (onReturnToProject ?? closeSettings) : undefined;
  const backLabel = onReturnToProject || linkedProject ? "Back to project" : "Back to Build";
  const activeTargets = targets.filter(({ id }) => selectedTargets.includes(id));
  const smartRunning = smart.panel === "running";
  const reviewing = smartRunning || smart.panel === "ready";

  function dismissSmart() {
    smart.close();
    composer.current?.focus({ preventScroll: true });
  }

  const latestTurn = chatTurns.at(-1);
  const replying = replyStage === "waiting";
  const builder = useBuilder(userId, "new", [
    chosenMode, chatOpen, chatTurns.length, latestTurn?.createdAt, draftContext, selectedTargets,
    planMode, briefImages.length, selectedPhoto?.id, inSettings, dictating, smartRunning,
  ]);
  const processing = navigating || builder.pending || readingBrief || addingImages || smartRunning || replying;
  const composerBusy = processing || dictating || Boolean(spokenPreview);

  // Block a second submit even if both events arrive before React commits.
  useLayoutEffect(() => {
    submitLock.current = false;
  }, [chatTurns, loadedProjects]);

  // Save complete turns immediately. Only the animation is temporary, so closing
  // or refreshing mid-reply can show the saved message without replaying it.
  useEffect(() => {
    if (!replyStage) return;
    if (!chatOpen || inSettings || !latestTurn) {
      setReplyStage(undefined);
      return;
    }
    const reduced = document.documentElement.dataset.motion === "Reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wait = reduced ? 400 : isPlanTurn(latestTurn) ? 1100 : 850;
    const timer = window.setTimeout(() => {
      setReplyStage(replying && !reduced ? "revealing" : undefined);
    }, replying ? wait : 1000);
    return () => window.clearTimeout(timer);
  }, [replyStage, replying, chatOpen, inSettings, latestTurn]);

  // A new signed-in brief builds immediately, even without an explicit platform.
  // Older conversations without a saved mode still open for review.
  const inConversation = chatOpen || Boolean(draftContext);
  const effectiveIntent = chosenMode ?? (inConversation ? "plan" : "build");
  const sendToChat = userId ? effectiveIntent !== "build" : inConversation || selectedTargets.length === 0;
  const activeDraft = chatOpen || hasInput;
  const savedText = Boolean(briefRestored && unsavedBriefKey && (prompt || draftName));
  const submitLabel = userId
    ? { ask: "Ask a question", plan: "Create a plan", build: "Build project" }[effectiveIntent]
    : sendToChat ? "Send message" : "Create draft";
  const currentPlan = chatTurns.findLast(isPlanTurn);
  const blocked = userId && usage && (usage.platformFull || usage.remaining === 0);
  const needsPhoto = missingPhotos > 0;
  const ready = !processing && !overLimit && !blocked && !needsPhoto;
  const canRun = ready && !dictating && !spokenPreview;
  const canSubmit = dictating ? ready && dictation.canSend
    : canRun && Boolean(prompt.trim() || (userId && (selectedPhoto || (currentPlan && !sendToChat))));
  const planLabel = userId ? "Plan detail" : "Plan mode";
  const activePlan = (!userId || effectiveIntent === "plan") ? planOptions.find(({ id }) => id === planMode) : undefined;
  const allProjects = loadedProjects ?? [];
  const projects = allProjects.filter(p=>!p.trashed);
  const favorites = useMemo(() => projectListing(loadedProjects ?? [], "Favorites", "", defaultListing).shown, [loadedProjects]);
  const recent = useMemo(() => projectListing(loadedProjects ?? [], "Recent", "", defaultListing).shown, [loadedProjects]);
  const projectFilter = { query: projectQuery, search: searchProjects };
  function selectTab(next: Shelf) {
    setActiveView(next);
    changeListing(defaultListing);
  }
  const listing = useMemo(
    () => projectListing(loadedProjects ?? [], shelf, projectQuery, listingOptions),
    [loadedProjects, shelf, projectQuery, listingOptions],
  );

  function planDraft(question: string, brief: string, revision = 0, selection = selectedTargets, mode = planMode) {
    const platforms: Target[] = selection.length ? selection : ["web"];
    const names = targets.filter(({ id }) => platforms.includes(id)).map(({ name }) => name);
    const deploymentTarget = platforms.includes("web") ? readDeploymentTarget(projectStorageKey).value : undefined;
    return makeDemoTurn(question, brief, names, mode === "quick", {
      revision, deploymentTarget, stackPreferences: loadStackPreferences(projectStorageKey), notes: activeKnowledgeNotes(projectStorageKey),
    });
  }

  function changePlanOptions(platforms: Target[], mode: PlanMode | null, improve = false) {
    setSelectedTargets(platforms);
    setPlanMode(mode);
    const plan = chatTurns.findLast(isPlanTurn);
    if (!plan) return;
    if (userId) {
      if (improve) void askBuilder("Improve the selected plan, keeping the same goal.", "plan", plan, true);
      return;
    }
    const next = planDraft(plan.question, plan.brief, plan.revision + (improve ? 1 : 0), platforms, mode);
    setChatTurns((previous) => previous.map((item) => item === plan ? next : item));
  }

  // Closing always starts fresh. Only a selection in Messages loads a saved draft.
  function switchDraft(index?: number) {
    setView("Build");
    smart.close();
    const next = index === undefined ? undefined : closedDrafts[index];
    chooseMode(readMode(next?.intent));
    const current: SavedDraft | undefined = chatTurns.length || hasInput ? {
      turns: chatTurns, feedback, platforms: selectedTargets, mode: planMode, intent: effectiveIntent,
      context: draftContext, prompt, name: draftName.trim(), images: briefImages, missingPhotos, chatOpen,
    } : undefined;
    setClosedDrafts((drafts) => {
      const remaining = index === undefined ? drafts : drafts.filter((_, i) => i !== index);
      return current ? [current, ...remaining] : remaining;
    });
    setShowDrafts(false);
    setMissingPhotos(next?.missingPhotos ?? 0);
    setPastedBrief("");
    setStarter(undefined);
    setEditingNext(false);
    builder.setNote("");
    setReplyStage(undefined);
    setChatTurns(next?.turns ?? []);
    setFeedback(next?.feedback ?? {});
    setPrompt(next?.prompt ?? next?.contextPrompt ?? "");
    setDraftName(typeof next?.name === "string" ? next.name.slice(0, 120) : "");
    setReference(undefined);
    setBriefImages(next?.images ?? []);
    setAttachmentError("");
    setDraftContext(next?.context);
    setSelectedTargets(next?.platforms ?? []);
    setPlanMode(next?.mode ?? null);
    setChatOpen(next?.chatOpen ?? Boolean(next));
    composer.current?.focus({ preventScroll: true });
  }

  function toggleDraft() {
    if (activeDraft) return switchDraft();
    chooseMode(userId ? "ask" : undefined);
    smart.close();
    setChatOpen(true);
    composer.current?.focus({ preventScroll: true });
  }

  function preparePrompt(index: number, kind: "follow" | "restore") {
    const previous = draftContext?.kind === "restore" ? draftContext.previous : prompt;
    if (kind === "restore") {
      setDraftContext({ index, kind, previous });
      setPrompt(chatTurns[index].question);
    } else {
      setDraftContext({ index, kind });
      setPrompt(previous);
    }
    composer.current?.focus();
  }

  function cancelContext() {
    if (draftContext?.kind === "restore") setPrompt(draftContext.previous);
    setDraftContext(undefined);
    composer.current?.focus();
  }

  async function askBuilder(question: string, mode: "ask" | "chat" | "plan", base?: DemoTurn, improving=false) {
    if (!canRun) return;
    setEditingNext(false);
    const platforms = selectedTargets.length ? selectedTargets : ["web"];
    await builder.send({
      mode, prompt: question, brief: base?.brief, originalRequest: originalRequest(chatTurns),
      platforms, detail: planMode ?? undefined, history: recentChat(chatTurns), reference: selectedPhoto?.src,
    }, (result) => {
      const plan = result.kind === "reply" ? undefined : buildPlan(result, base && improving ? base.question : question, base);
      if (mode === "plan" && base && plan && improving) {
        setChatTurns(turns => turns.map(turn => turn === base ? plan : turn));
        return;
      }
      const turn = plan ?? { question, reply: result.message, createdAt: new Date().toISOString() };
      if (!chatOpen) setReplyStage("revealing");
      setChatTurns(turns => [...turns, turn]);
      setChatOpen(true);
      setDraftContext(undefined);
      setPrompt(value=>value!==prompt ? value : draftContext?.kind === "restore" ? draftContext.previous : "");
      if (composer.current?.form?.contains(document.activeElement) && !document.activeElement?.closest(".draft-header")) {
        composer.current.focus({ preventScroll: true });
      }
    });
    // A reference stays selected for this draft until removed or the draft is closed.
  }

  function buildFromDraft(plan?: DemoTurn) {
    createProject(prompt.trim() || plan?.brief || "", plan);
  }

  function sendBrief() {
    if (!canSubmit) return;
    if (dictating) return dictation.send();
    submitBrief(prompt.trim() || (effectiveIntent === "ask"
      ? "Describe this design and suggest improvements."
      : "Create a responsive website inspired by the selected photo."));
  }

  function submitBrief(description: string) {
    const question = description.trim();
    if (!question || !canRun || submitLock.current) return;
    if (userId) {
      const base = draftContext ? chatTurns[draftContext.index] : chatTurns.findLast(isPlanTurn);
      if (!sendToChat) return currentPlan ? buildFromDraft(currentPlan) : createProject(question);
      void askBuilder(question, effectiveIntent === "ask" ? "ask" : "plan",
        base && isPlanTurn(base) && draftContext?.kind !== "restore" ? base : undefined);
      return;
    }
    submitLock.current = true;
    if (!sendToChat) return createProject(question);

    const reply = conversationReply(question, "build");
    const base = draftContext ? chatTurns[draftContext.index] : chatTurns.findLast(isPlanTurn);
    const priorBrief = draftContext?.kind !== "restore" && base && isPlanTurn(base) ? base.brief : undefined;
    const brief = [priorBrief, question].filter(Boolean).join("\n");
    if (!reply && brief.length > briefLimit) {
      submitLock.current = false;
      setAttachmentError("This plan and follow-up exceed 4,000 characters. Shorten the text or start a new draft.");
      return;
    }
    const turn = reply ? { question, reply, createdAt: new Date().toISOString() }
      : planDraft(question, brief);
    setChatTurns((previous) => [...previous, turn]);
    setReplyStage("waiting");
    setChatOpen(true);
    setDraftContext(undefined);
    setPrompt(draftContext?.kind === "restore" ? draftContext.previous : "");
    composer.current?.focus({ preventScroll: true });
  }
  const conversations = panel === "messages" ? projects.flatMap((project) => {
    const latestMessage = project.workspace?.turns.findLast((turn, index) => turn.question.trim() && (index > 0 || !isPlanTurn(turn)));
    return latestMessage ? [{ project, latestMessage }] : [];
  }).sort((a, b) => (b.latestMessage.createdAt ?? "").localeCompare(a.latestMessage.createdAt ?? "")) : [];
  const projectAlerts = notifications.preferences.inApp && notifications.preferences.projects
    ? publishNotifications.flatMap((id) => projects.find((project) => project.id === id) ?? []) : [];
  const hasNotifications = projectAlerts.length > 0 || notifications.notices.length > 0;

  return <SettingsNavigation value={openSettingsPage}>
    <div className={`shell ${sidebarHidden ? "sidebar-hidden" : ""}`} data-build={!inSettings || undefined} data-settings={inSettings || undefined} data-animate-sidebar={animateSidebar}
      data-page-reload-pending={!loadedProjects || !briefRestored || undefined}>
      {mobileLayout && <button type="button" className="scrim" disabled={!mobileSidebar} aria-hidden={!mobileSidebar} aria-label="Close navigation" onClick={() => { setMobileSidebar(false);requestAnimationFrame(()=>sidebarToggle.current?.focus({preventScroll:true})); }} />}
      <aside id="workspace-sidebar" className={`sidebar ${mobileSidebar ? "mobile-open" : ""}`} inert={!sidebarOpen} aria-label={inSettings ? "Settings navigation" : "Workspace navigation"}>
        {workspaceBack ? <>
          <div className="brand">
            <Image className="brand-mark" src="/favicon.svg" alt="" width={34} height={34} loading="eager" />
            <button ref={settingsBack} type="button" className="workspace-back" aria-label={backLabel} onClick={workspaceBack}>
              <ArrowLeft size={17} aria-hidden="true" /><span>Back</span>
            </button>
          </div>
          <div className="sidebar-main">
            <nav aria-label="Workspace settings">
              {settingsPages.map(({ id, label, icon: Icon }) => <button key={id} type="button" className={`nav-item ${settingsPage === id ? "current" : ""}`}
                aria-current={settingsPage === id ? "page" : undefined} onClick={() => openSettingsPage(id)}><Icon size={18} aria-hidden="true" />{label}</button>)}
            </nav>
          </div>
          <div className="sidebar-footer">
            <button type="button" className="nav-item current" aria-current="true" onClick={openSettings}><Settings size={18} aria-hidden="true" />Settings</button>
          </div>
        </> : <BuildNavigation active={view === "Build" ? "Build" : libraryTitle} favorites={favorites} mobile={mobileLayout} visit={visit} pick={openPicker}
          searchField={<ProjectSearch {...projectFilter}
            placeholder={shelf === "My projects" ? "Search projects" : shelf === "Published websites" ? "Search published" : "Search " + shelf.toLowerCase()}
            matches={view === "Build" || mobileLayout || (listing.active && !listing.shown.length) ? listing.shown : undefined}
            folder={listing.active}
            clearFolder={() => changeListing({ ...listingOptions, folder: "" })}
            showResults={() => visit(shelf, true)} />}
          ready={!!loadedProjects && !!userId} busy={composerBusy} usage={usage} failed={usageStatus==="failed"}
          toggle={() => {
            toggleSidebar();
            requestAnimationFrame(() => {
              if (!document.activeElement?.matches(".project-search input")) sidebarToggle.current?.focus({ preventScroll: true });
            });
          }}
          shared={()=>{
            showBuild();
            requestAnimationFrame(()=>{
              if(mobileLayout)sidebarToggle.current?.focus({preventScroll:true});
              sharedButton.current?.click();
            });
          }}
          settings={openSettings} settingsButton={button=>{settingsButton.current=button;}}
          help={()=>openSettingsPage("support")} />}
      </aside>
      <div ref={workspace} className="workspace" inert={!inSettings && mobileLayout && mobileSidebar} data-settings={inSettings || undefined}>
        <header className="topbar">
          <div className="top-left">
            <button ref={sidebarToggle} type="button" className="icon-button sidebar-toggle" aria-label={sidebarAction} title={sidebarAction} aria-controls="workspace-sidebar" aria-expanded={sidebarOpen} onClick={toggleSidebar}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M2.5 4h19m-13 5.3h13m-13 5.4h13m-19 5.3h19" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
                <path d="M1.7 12 6.8 8.2v7.6Z" fill="currentColor" />
              </svg>
            </button>
            {workspaceBack && !sidebarOpen && <button type="button" className="workspace-back workspace-header-back" aria-label={backLabel} onClick={workspaceBack}>
              <ArrowLeft size={17} aria-hidden="true" /><span>Back</span>
            </button>}
            {inSettings ? <strong>Settings</strong> : <>
              <button className="build-home" type="button" onClick={() => visit("Build")}>Workspace <ChevronRight size={14} /></button>
              <strong>{view === "Build" ? "Build" : libraryTitle}</strong>
            </>}
          </div>
          <div className="top-actions">
            {panelActions.map(({ id, label, icon: Icon }) => <button key={id} type="button" className="icon-button" title={label} aria-label={label}
              aria-expanded={panel === id} data-has-alerts={id === "notifications" && hasNotifications || undefined}
              aria-description={id === "notifications" && hasNotifications ? "You have notifications" : undefined}
              onClick={(event) => {
                headerPanelTrigger.current = event.currentTarget;
                setPanel(panel === id ? null : id);
              }}><Icon size={19} aria-hidden="true" /></button>)}
            <ProfileMenu profile={profile}
              usage={!inSettings && userId ? <BuildUsage profile busy={builder.pending} onUsage={setUsage} onStatus={setUsageStatus} /> : undefined}
              onOpen={() => setPanel(null)} onProfileSettings={openSettings} onSecurity={() => openSettingsPage("security")} />
          </div>
          {panel && <div ref={headerPanel} className="popover" tabIndex={-1} role="region" aria-label={panelActions.find(({ id }) => id === panel)?.label}>
            <div className="popover-heading"><strong>{panelActions.find(({ id }) => id === panel)?.label}</strong><button type="button" className="icon-button" aria-label="Close panel" onClick={() => {
              setPanel(null);
              headerPanelTrigger.current?.focus();
            }}><X size={16} aria-hidden="true" /></button></div>
            {panel === "activity" && (projects.length ? <ul className="header-panel-list">{projects.slice(0, 4).map((project) =>
              <li key={project.id}><Link href={`/projects/${encodeURIComponent(project.id)}`}>
                <strong>{project.publishedSite ? "Website published" : "Draft created"}</strong><span>{project.name}</span>
              </Link></li>
            )}</ul> : <p>No recent project activity.</p>)}
            {panel === "help" && <>
              <p>Find help with building, previewing, and publishing your project.</p>
              <div className="header-help-guides">{helpGuides.map(({ title, text }) => <details key={title}>
                <summary><ChevronRight size={15} aria-hidden="true" />{title}</summary><p>{text}</p>
              </details>)}</div>
            </>}
            {panel === "messages" && (conversations.length ? <>
              <p>Recent project conversations</p>
              <ul className="header-panel-list">{conversations.map(({ project, latestMessage }) =>
                <li key={project.id}><Link href={`/projects/${encodeURIComponent(project.id)}?view=chat`}>
                  <strong>{project.name}</strong><span className="header-message-preview">{latestMessage.question}</span>
                </Link></li>
              )}</ul>
            </> : <p>No project messages yet.</p>)}
            {panel === "messages" && !inSettings && userId && !activeDraft &&
              <button type="button" className="secondary" disabled={composerBusy}
                onClick={() => { setPanel(null); setView("Build"); toggleDraft(); }}><Bot size={16} />AI Chat</button>}
            {panel === "messages" && !inSettings && closedDrafts.length > 0 && (
              <button type="button" className="secondary" aria-haspopup="dialog" disabled={composerBusy}
                onClick={() => {
                  headerPanelTrigger.current?.focus({ preventScroll: true });
                  setPanel(null);
                  setView("Build");
                  setShowDrafts(true);
                }}>Draft history</button>
            )}
            {panel === "notifications" && <>
              {hasNotifications ? <ul className="header-panel-list notification-bell-list">
                {projectAlerts.map((project) => <li key={project.id}>
                  <Link href={`/projects/${encodeURIComponent(project.id)}`}><strong>Publishing needs attention</strong><span>{project.name}</span></Link>
                  <button type="button" className="icon-button" aria-label={`Dismiss publishing alert for ${project.name}`} onClick={() => {
                    headerPanel.current?.focus({ preventScroll: true });
                    notifications.dismissPublish(project.id);
                  }}><X size={15} aria-hidden="true" /></button>
                </li>)}
                {notifications.notices.map((notice) => <li key={notice.id}>
                  {notice.ticketId
                    ? <a href={workspaceNoticeLink(notice)} onClick={() => setPanel(null)}><strong>{notice.title}</strong><span>{workspaceNoticeDetail(notice)}</span></a>
                    : <SettingsLink href={workspaceNoticeLink(notice)}><strong>{notice.title}</strong><span>{workspaceNoticeDetail(notice)}</span></SettingsLink>}
                  <button type="button" className="icon-button" aria-label={`Dismiss ${notice.title}`} onClick={() => {
                    headerPanel.current?.focus({ preventScroll: true });
                    notifications.dismiss(notice.id);
                  }}><X size={15} aria-hidden="true" /></button>
                </li>)}
              </ul> : <p>{notifications.preferences.inApp ? "You’re all caught up." : "In-app notifications are off."}</p>}
              <button type="button" className="secondary" onClick={() => { setPanel(null); openSettingsPage("notifications"); }}>Notification settings</button>
            </>}
          </div>}
        </header>
        {settingsPage === "profile" ? <WorkspaceProfile profile={profile} />
          : settingsPage === "appearance" ? <Appearance {...appearance} />
          : settingsPage === "knowledge" ? <KnowledgeSettings projects={loadedProjects} initialProjectId={settingsProjectId}
            startAdding={addKnowledge} onProjectsChange={setProjects} />
          : settingsPage === "skills" ? <SkillsSettings projects={loadedProjects} initialProjectId={onReturnToProject ? settingsProjectId : undefined}
            unreadable={projectsUnreadable} retry={refreshProjects}
            startAdding={addSkill} onProjectsChange={setProjects} />
          : settingsPage === "stacks" ? <StacksSettings projectStack={projectStack} />
          : settingsPage === "deployment" ? <DeploymentSettings project={projectStack} />
          : settingsPage ? <AdditionalWorkspaceSettings key={settingsPage} section={settingsPage} profile={profile} projects={loadedProjects}
            currentProjectId={settingsProjectId} onManageGitHub={onManageGitHub}
            projectsUnreadable={projectsUnreadable} retryProjects={refreshProjects}
            notificationSettings={notifications} notificationIds={publishNotifications} onDismissNotification={notifications.dismissPublish}
            supportTopic={onReturnToProject ? projectSupportTopic :
              settingsPage === "support" && typeof window !== "undefined" ? window.history.state?.supportTopic : undefined}
            onOpenSection={openSettingsPage} onProjectsChange={setProjects} />
          : <main ref={viewport} className="build" data-library={view!=="Build"||undefined} aria-label="Build content" tabIndex={0}>
          <div className="build-entry" hidden={view!=="Build"}>
            {view === "Build" && !mobileLayout && sidebarHidden && <ProjectSearch {...projectFilter} matches={listing.shown} showResults={() => visit("My projects", true)} />}
            <section className="intro">
              <h1>What will you <em>build?</em></h1>
              <p>Describe your idea, then use Smart to refine it.</p>
            </section>
            <div className="targets" role="group" aria-label="Build target">
              {targets.filter((item) => "action" in item).map(({ id, action, name, icon: Icon }) => (
                <button className="target" aria-label={action} data-platform={id}
                  data-default={userId && id === "web" && !selectedTargets.length && effectiveIntent === "build" || undefined}
                  type="button" key={id} disabled={composerBusy} aria-pressed={selectedTargets.includes(id)} onClick={() => toggleTarget(id)}>
                  <span className="target-icon"><Icon size={17} aria-hidden="true" /></span>
                <span className="target-label">{name}</span>
                </button>
              ))}
            </div>
            <form className="composer build-composer rounded-2xl" data-ai={userId ? true : undefined}
              onKeyDown={(event) => {
                if (event.key !== "Escape" || event.defaultPrevented || !(reviewing || showingHints)) return;
                event.preventDefault();
                if (showingHints) {
                  smart.dismissHint(smart.hints[0]);
                  composer.current?.focus({ preventScroll: true });
                } else dismissSmart();
              }}
              onSubmit={(event) => {
                event.preventDefault();
                sendBrief();
              }}>
              {(reviewing || showingHints) && <div className="smart-edge" aria-hidden="true" />}
              {userId && <DraftHeader name={draftName} change={setDraftName}
                suggestion={suggestProjectName(currentPlan?.brief ?? prompt)}
                saved={savedText ? "Saved on this device" : chatTurns.length ? "Saved in this tab" : ""}
                photos={Boolean(briefImages.length || missingPhotos)}
                failed={saveFailed || chatSaveFailed} retry={() => retrySave(n => n + 1)}
                active={activeDraft} busy={composerBusy} close={toggleDraft} />}
              {(chatOpen || reviewing) && <div className="smart-space">
                {chatOpen && <DemoChat activity={builder.pending ? builder.activity : undefined}
                  turns={chatTurns}
                  showTimestamps={preferences.showTimestamps}
                  autoScroll={preferences.autoScroll}
                  showChecks={preferences.showChecks}
                  draft={{
                    replyStage,
                    feedback,
                    onFeedback: (index, value) => setFeedback((old) => ({ ...old, [index]: value })),
                    onPrompt: preparePrompt,
                  }}
                  canCreate={canRun}
                  onImprove={() => changePlanOptions(selectedTargets, planMode, true)}
                  onApply={(text) => {
                    if (composerBusy) return;
                    appendBrief(text);
                    if (!userId) setChatOpen(false);
                  }}
                  onBuild={(turn) => userId
                    ? buildFromDraft(turn)
                    : createProject(`${turn.brief}\n\n${formatPlan(turn)}`, turn)}
                />}
                {reviewing && <SmartReview review={smart} onClose={dismissSmart} />}
              </div>}
              <div className="composer-targets" role="group" aria-label="Selected platforms">
                {activeTargets.map((platform) => <span key={platform.id} className="composer-target" data-platform={platform.id}>
                  <span className="target-icon"><platform.icon size={13} aria-hidden="true" /></span>
                  {"action" in platform ? platform.action : platform.name}
                  <button type="button" className="remove-target" disabled={composerBusy} aria-label={`Remove ${platform.name}`} title={`Remove ${platform.name}`} onClick={() => {
                    toggleTarget(platform.id);
                    composer.current?.focus();
                  }}><X size={13} aria-hidden="true" /></button>
                </span>)}
              </div>
              {userId && currentPlan && <div className="brief-plan" title={currentPlan.brief}>
                <ListChecks size={15} aria-hidden="true" />
                <span>Current plan · {currentPlan.brief}</span>
              </div>}
              {draftContext && <div className="draft-context">
                <span>{draftContext.kind === "restore" ? "Editing" : "Following up on"} “{chatTurns[draftContext.index].question}”</span>
                <button type="button" className="remove-target" aria-label="Cancel message action" onClick={cancelContext}><X size={14} /></button>
              </div>}
              <label className="sr-only" htmlFor="brief">Project description</label>
              <textarea ref={composer} id="brief" value={!editingNext && chatOpen && builder.pending && builder.activity && visibleBrief.trim() === builder.activity.prompt ? "" : visibleBrief} readOnly={dictating || Boolean(spokenPreview)}
                onChange={(event) => {
                  if (builder.pending) setEditingNext(true);
                  setStarter(undefined);
                  setAttachmentError("");
                  setPrompt(event.target.value);
                }} aria-invalid={overLimit}
                aria-describedby={showingHints ? "brief-hint" : "brief-status"}
                placeholder={showingHints ? "Start with a rough idea, like “a booking website for my barbershop”…"
                  : draftContext?.kind === "follow" ? "Ask a follow-up question…"
                  : !userId ? "Describe the app you want to build…"
                  : effectiveIntent === "ask" ? "What would you like to ask?"
                  : effectiveIntent === "plan" ? "What should we plan?" : "Describe what you want to build…"}
                onKeyDown={(event) => {
                  if (!preferences.enterToSend || event.key !== "Enter" || event.shiftKey || event.ctrlKey ||
                    event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
                  event.preventDefault();
                  if (canSubmit && !event.repeat) event.currentTarget.form?.requestSubmit();
                }} />
              {userId ? <VisualReference draft photos={briefImages} chosen={selectedPhoto} busy={composerBusy} onChange={setReference}
                remove={id => {
                  if (id === selectedPhoto?.id) setReference(undefined);
                  setBriefImages(current => current.filter(image => image.id !== id));
                  composer.current?.focus({ preventScroll: true });
                }} /> : briefImages.length > 0 && <ul className="brief-images" aria-label="Attached images">
                {briefImages.map((image) => <li key={image.id}>
                  <Image src={image.src} alt={image.name} width={44} height={44} unoptimized />
                  <button type="button" className="remove-target" aria-label={`Remove ${image.name}`} onClick={() => {
                    setBriefImages((current) => current.filter(({ id }) => id !== image.id));
                    composer.current?.focus();
                  }}><X size={13} aria-hidden="true" /></button>
                </li>)}
              </ul>}
              {showingHints && <SmartHints hints={smart.hints} dismiss={smart.dismissHint} />}
              {needsPhoto && <div className="brief-warning" role="status">
                <span>Reattach {missingPhotos === 1 ? "the missing photo" : `the ${missingPhotos} missing photos`} after reload. Select a photo again to share it with AI.</span>
                <button type="button" onClick={() => setMissingPhotos(0)}>Continue without</button>
              </div>}
              {blocked && usage && <div className="brief-warning" role="status">
                <span>{usage.platformFull ? "Shared daily AI limit reached." : "No AI requests left today."} Resets at {new Date(usage.resetsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", timeZoneName: "short" })}. Your draft is safe.</span>
                <button type="button" aria-disabled={usageStatus === "checking"} onClick={() => {
                  if (usageStatus !== "checking") window.dispatchEvent(new Event("build-usage-change"));
                }}>{usageStatus === "checking" ? "Checking…" : usageStatus === "failed" ? "Check failed. Retry" : "Check again"}</button>
              </div>}
              <div className="brief-feedback">
                <div id="brief-status" role="status" aria-live="polite">
                  {builder.pending && builder.activity ? (chatOpen ? null : <ChatWork activity={builder.activity} />)
                    : navigating ? "Opening your project…"
                    : overLimit ? `Remove ${visibleBrief.length - briefLimit} more ${visibleBrief.length === briefLimit + 1 ? "character" : "characters"}.`
                    : readingBrief ? "Reading your file…"
                    : builder.note || (!userId ? "Sign in for AI builds."
                      : currentPlan && prompt.trim() ? "Building will include the plan and your new text."
                      : !blocked && usage && usage.remaining <= 3 ? `${usage.remaining} AI ${usage.remaining === 1 ? "request" : "requests"} left today.`
                      : null)}
                </div>
                {visibleBrief.length >= 3500 && <span className="brief-count" data-over={overLimit}>{visibleBrief.length} / {briefLimit}</span>}
              </div>
              <div ref={composerFooter} className="composer-footer" role="group" aria-label="Builder tools" onKeyDown={(event) => {
                if (event.key !== "Escape" || !(event.target instanceof Element)) return;
                const menu = event.target.closest<HTMLDetailsElement>("details[open]");
                if (!menu) return;
                event.preventDefault();
                menu.open = false;
                menu.querySelector("summary")?.focus();
              }}>
                <div className="composer-tools">
                  <input ref={photoFiles} type="file" accept="image/*" multiple hidden onChange={(event) => {
                    const files = Array.from(event.currentTarget.files ?? []);
                    event.currentTarget.value = "";
                    void importPhotos(files);
                  }} />
                  <input ref={briefFile} type="file" accept=".txt,.md,text/plain,text/markdown" hidden onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    void importBrief(file);
                  }} />
                  <details ref={importMenu} name="builder-tools" className="composer-menu import-menu" onToggle={(event) => {
                    if (!event.currentTarget.open) setShowBriefFiles(false);
                  }}>
                    <summary className="icon-button" aria-label="Add attachments" title="Add attachments"><Plus size={19} aria-hidden="true" /></summary>
                    <div className="composer-menu-panel import-panel" aria-label="Attachment options">
                      <button type="button" className="composer-menu-option" disabled={composerBusy || briefImages.length >= imageLimit} onClick={() => photoFiles.current?.click()}>
                        <ImageIcon size={18} aria-hidden="true" />
                        <span>Photos<small>Up to {imageLimit} per draft</small></span>
                      </button>
                      <button type="button" className="composer-menu-option" disabled={composerBusy || briefImages.length >= imageLimit} onClick={() => void addScreenshot()}>
                        <Camera size={18} aria-hidden="true" /><span>Screenshot</span>
                      </button>
                      {userId && tools.map(([name,Icon])=><button type="button" className="composer-menu-option" key={name}
                        disabled={composerBusy} onClick={()=>openPicker(name)}><Icon size={18} aria-hidden/><span>{name}</span></button>)}
                      <button type="button" className="composer-menu-option" aria-expanded={showBriefFiles} aria-controls="brief-file-options" onClick={() => setShowBriefFiles(!showBriefFiles)}>
                        <Paperclip size={18} aria-hidden="true" /><span>Files</span>
                      </button>
                      <div id="brief-file-options" className="brief-file-options" hidden={!showBriefFiles} onDragOver={(event) => {
                        if (!event.dataTransfer.types.includes("Files")) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "copy";
                      }} onDrop={(event) => {
                        if (!event.dataTransfer.files.length) return;
                        event.preventDefault();
                        void importBrief(event.dataTransfer.files[0]);
                      }}>
                        <label htmlFor="paste-brief">Import a brief</label>
                        <textarea id="paste-brief" rows={2} placeholder="Drop a file or paste text…" value={pastedBrief} onChange={(event) => setPastedBrief(event.target.value)} />
                        <div className="import-actions">
                          <button type="button" className="secondary" disabled={composerBusy} onClick={() => briefFile.current?.click()}>Browse files</button>
                          <button type="button" className="secondary" disabled={composerBusy || !pastedBrief.trim()} onClick={() => {
                            closeImportMenu();
                            appendBrief(pastedBrief.trim());
                            setPastedBrief("");
                            setAttachmentError("");
                          }}>Add text</button>
                        </div>
                      </div>
                    </div>
                  </details>
                  <details name="builder-tools" className="composer-menu platform-picker">
                    <summary className="icon-button" aria-label="More platforms" title="More platforms"><Globe2 size={19} aria-hidden="true" /></summary>
                    <fieldset className="platform-options" disabled={composerBusy}>
                      <legend className="sr-only">Project platforms</legend>
                      {targets.map(({ id, name }) => <label key={id}><input type="checkbox" checked={selectedTargets.includes(id)} onChange={() => toggleTarget(id)} />{name}</label>)}
                    </fieldset>
                  </details>
                  <details name="builder-tools" className="composer-menu plan-menu">
                    <summary className={`icon-button plan-toggle ${activePlan ? "plan-active" : ""}`} aria-label={activePlan ? `${planLabel}: ${activePlan.label} on` : planLabel} title={planLabel}>
                      {activePlan && <strong aria-hidden="true">{activePlan.badge}</strong>}
                      <ListChecks size={19} aria-hidden="true" />
                      {activePlan && <span aria-hidden="true">ON</span>}
                    </summary>
                    <div className="composer-menu-panel plan-panel" role="group" aria-labelledby="plan-mode-heading">
                      <h2 id="plan-mode-heading">{planLabel}</h2>
                      {userId && <p>Choose a detail level to switch to Plan. Review the steps before building.</p>}
                      {planOptions.map(({ id, label, description, icon: Icon }) => (
                        <button key={id} type="button" className="composer-menu-option" aria-pressed={planMode === id} disabled={composerBusy} onClick={event => {
                          if (userId) chooseMode("plan");
                          changePlanOptions(selectedTargets, id);
                          const menu = event.currentTarget.closest("details");
                          if (menu) menu.open = false;
                          composer.current?.focus({ preventScroll: true });
                        }}>
                          <Icon size={18} aria-hidden="true" />
                          <span>{label}<small>{description}</small></span>
                          {planMode === id && <Check className="plan-check" size={17} aria-hidden="true" />}
                        </button>
                      ))}
                      {activePlan && <div className="plan-off">
                        <button type="button" className="composer-menu-option" onClick={(event) => {
                          event.currentTarget.closest("details")?.querySelector("summary")?.focus();
                          changePlanOptions(selectedTargets, null);
                        }}><X size={18} aria-hidden="true" />{userId ? "Reset plan detail" : "Turn off plan mode"}</button>
                      </div>}
                    </div>
                  </details>
                  <button type="button" className="icon-button smart-toggle" aria-label="Smart" title="Suggest clearer wording without using an AI request"
                    disabled={dictating || Boolean(spokenPreview) || addingImages || readingBrief || builder.pending || overLimit}
                    aria-expanded={prompt.trim() ? reviewing : undefined}
                    aria-controls={reviewing ? "brief-review" : showingHints ? "smart-hints" : undefined}
                    onClick={smart.toggle}>
                    <Sparkles size={17} aria-hidden="true" /><span>{smartRunning ? "Refining…" : "Smart"}</span>
                  </button>
                </div>
                <div className="composer-tools">
                  {smart.undo && !smart.panel && <button type="button" className="smart-undo" onClick={smart.undo}
                    disabled={dictating || Boolean(spokenPreview)} aria-label="Undo Smart edit" title="Undo Smart edit">
                    <Undo2 size={15} aria-hidden="true" /><span>Undo</span>
                  </button>}
                  {!userId && <button type="button" disabled={dictating || addingImages}
                    className={activeDraft ? "draft-toggle" : "icon-button chat-toggle"}
                    aria-label={activeDraft ? "Close draft" : "AI Chat"} aria-expanded={activeDraft}
                    aria-controls={chatOpen ? "demo-chat" : hasInput ? "brief" : undefined} onClick={toggleDraft}>
                    {activeDraft ? <><X size={16} aria-hidden="true" /><span>Close draft</span></> : <Bot size={18} aria-hidden="true" />}
                  </button>}
                  <MicrophoneControls {...dictation.controls} draft={prompt} context={effectiveIntent}
                    onTranscript={(words, focus) => appendBrief(words, focus, joinDictation)} onSend={sendBrief} />
                  {userId && <IntentPicker value={effectiveIntent} busy={composerBusy} onChange={mode => {
                    chooseMode(mode);
                    builder.setNote("");
                  }} />}
                  {builder.pending
                ? <button key="submit" type="button" className="create smart-stop-circle" aria-label="Stop generating" title="Stop generating" onClick={event => { event.preventDefault(); builder.cancel(); }}><Square size={13} fill="currentColor" /></button>
                : smartRunning
                    ? <button key="stop" type="button" className="create smart-stop-circle" aria-label="Stop Smart review" title="Stop Smart review" onClick={dismissSmart}><Square size={13} fill="currentColor" aria-hidden="true" /></button>
                    : <button key="submit" type="submit" className="create ub-build" aria-label={submitLabel}
                        title={dictating ? "Finish and send" : submitLabel} disabled={!canSubmit}><ArrowUp size={19} aria-hidden="true" /></button>}
                </div>
              </div>
              {showDrafts && <DraftHistory drafts={closedDrafts} onPick={switchDraft} onClose={() => setShowDrafts(false)} />}
              {addingImages && <p className="stack" role="status">Adding images…</p>}
              {attachmentError && <p className="import-error" role="status">{attachmentError}</p>}
            </form>
            {userId && <p className="brief-preview-note">
              {selectedTargets.some(target => target !== "web")
                ? "Web preview first. Native builds, app releases and live services need separate setup."
                : "Start with a web preview. Live payments, bookings and data connections need separate setup."}
            </p>}
            <Starters busy={composerBusy} pick={pickStarter} />
            {starter && <div className="starter-choice" ref={starterChoice} role="group" aria-label="Use starter"
              onKeyDown={event => {
                if (event.key !== "Escape") return;
                setStarter(undefined);
                composer.current?.focus();
              }}>
              <p>{starter}</p>
              <button type="button" disabled={composerBusy} onClick={() => pickStarter(starter, "add")}>Add to brief</button>
              <button type="button" disabled={composerBusy} onClick={() => pickStarter(starter, "replace")}>Replace text</button>
              <button type="button" onClick={() => { setStarter(undefined); composer.current?.focus(); }}>Cancel</button>
            </div>}
          </div>
          {error && <p className="error" role="status">{error}</p>}
          <section className="projects" id="build-projects" aria-label="Project library" tabIndex={-1} aria-busy={!loadedProjects}>
            {userId && <SharedProjects trigger={sharedButton} key={userId} store={store} update={setProjects} disabled={composerBusy || !loadedProjects} />}
            {loadedProjects && <Library mobile={mobileLayout} shelf={shelf} update={setProjects} listing={listing}
              recent={view === "Build" ? recent : undefined} selectTab={selectTab} viewAll={() => visit("My projects")}
              create={() => openPicker("New project")} busy={composerBusy}
              changeListing={changeListing} filterBy={projectFilter} />}
            {loadedProjects && <ProjectBackupControls projectCount={projects.length} onProjectsRestored={setProjects} />}
          </section>
        </main>}
      </div>
      {!inSettings && picker && (picker==="Templates" || picker==="New project" ?
        <StartPicker choose={picker} projects={projects} blank={()=>void newProject()} close={closePicker}
          demo={!chatOpen && !prompt && !briefImages.length && !dictating && !addingImages ? createCleaningDemo : undefined}
          useText={picker==="New project" ? newProject : insertResource} copied={next=>{setPicker(undefined);setProjects(next);visit("My projects");}}/> :
        userId && <ResourcePicker user={userId} tool={picker} brief={prompt} close={closePicker} useInBuild={insertResource}/>)}
      <ControlTooltips />
    </div>
  </SettingsNavigation>;
}
