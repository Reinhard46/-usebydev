"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MouseEventHandler, ReactNode, RefObject } from "react";
import { ArrowDownToLine, Check, ChevronDown, ChevronLeft, Copy, ExternalLink, Folder, Monitor, Rocket, Smartphone, X } from "lucide-react";
import qrcode from "qrcode-generator";
import { GitHubMark } from "../../github/mark";
import { RepositoryForm, useRepositoryEditor } from "../../github/repository-editor";
import { githubRepository } from "../../github/repository-url";
import { DemoPlanSections } from "../../build/demo-chat";
import { useProjectStorage } from "../../build/project-scope";
import { downloadJson, downloadProject, workspaceSteps } from "../../build/project-data";
import type { Project, ProjectWorkspace } from "../../build/project-data";
import { useNotificationIdentity, addWorkspaceNotice, playWorkspaceTone } from "../../build/workspace-notices";
import { setPublishNotification } from "../../build/publish-notifications";
import WorkspaceNavigation from "../../build/workspace-navigation";
import type { SiteContent } from "../site-content";
import { siteDescription } from "../site-content";
import PushControl from "../../github/push-control";
import type { WebsiteFile } from "../website-code-data";
import { insertFavicon, downloadWebsiteFiles, loadWebsiteFiles } from "../website-files";
import { websiteFavicon } from "../website-favicon";
import ProjectDomain from "./project-domain";
import ProjectInfo from "./project-info";
import { closeAnimatedPanel, useProjectPopover } from "./project-popover";
import ProjectShare, { copyWebsiteLink, publicWebsiteAddress } from "./project-share";
import type { ShareView } from "./project-share";
import ProjectToolTabs from "./project-tool-tabs";

const titles = {
  projects: "Projects", share: "Share project", source: "Website code", repository: "GitHub integration",
  storage: "App hosting", domains: "App hosting", publish: "Publish website",
  history: "Chat history", plan: "Applied plan", checks: "Build checks", more: "Project info", qr: "Open on your phone",
};

export type ProjectTool = keyof typeof titles;
export { GitHubMark, githubRepository };

export function ToolButton({ label, children, onClick }: { label: string; children: ReactNode; onClick: MouseEventHandler<HTMLButtonElement> }) {
  return <button type="button" className="icon-button project-tool-button" aria-label={label} onClick={onClick}>{children}</button>;
}

function WebsiteQr({ url }: { url: string }) {
  const qr = qrcode(0, "M");
  try {
    qr.addData(url);
    qr.make();
  } catch {
    return <p>This address is too long for a QR code. Copy the link or use a shorter website address.</p>;
  }
  const modules = qr.getModuleCount();
  let path = "";
  for (let row = 0; row < modules; row++) {
    for (let column = 0; column < modules; column++) {
      if (qr.isDark(row, column)) path += `M${column + 4} ${row + 4}h1v1h-1Z`;
    }
  }
  return <div className="project-qr-card">
    <svg className="project-qr" width="196" height="196" viewBox={`0 0 ${modules + 8} ${modules + 8}`} role="img" aria-label="QR code for the published website" shapeRendering="crispEdges"><rect width="100%" height="100%" fill="white" /><path d={path} fill="black" /></svg>
  </div>;
}

function ShareQrDialog({ dialog, children, onClose }: { dialog: RefObject<HTMLDialogElement | null>; children: ReactNode; onClose: () => void }) {
  useProjectPopover(dialog);

  return <dialog ref={dialog} className="project-tool-panel project-share-modal" data-qr="true" aria-labelledby="project-share-qr-title"
    onCancel={(event) => { event.preventDefault(); event.stopPropagation(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="project-tool-card">
      <header>
        <h2 id="project-share-qr-title"><Smartphone size={17} aria-hidden="true" />{titles.qr}</h2>
        <button type="button" className="icon-button" aria-label="Close QR code" onClick={onClose}><X size={18} aria-hidden="true" /></button>
      </header>
      <div className="project-tool-content">{children}</div>
    </div>
  </dialog>;
}

import {PublishReview} from "./publish-review";
import type { PreviewReport } from "../website-frame";
import { sameWebsiteFiles } from "../website-code-data";
type Props = {
  report?: PreviewReport;
  previewLoadFailed?: boolean;
  preparePublish?: () => boolean;
  tool: ProjectTool;
  project: Project & { workspace: ProjectWorkspace };
  site: SiteContent;
  viewport: RefObject<HTMLDivElement | null>;
  dialog: RefObject<HTMLDialogElement | null>;
  previewPath: string;
  fileCount?: number;
  shareAnchor?: HTMLButtonElement;
  headerAnchor?: HTMLButtonElement;
  navigationWarning?: string;
  onClose: () => void;
  onOpen: (tool: ProjectTool) => void;
  onPreview: () => void;
  onUpdate: (changes: Partial<Pick<Project, "name" | "publishedSite" | "shareWebsiteUrl" | "favicon">>) => boolean;
  onTeam: () => void;
  onChat: () => void;
  onChecklist: () => void;
};

function ProjectRepository({ project, downloadAction, files, blocked }: {
  project: Project; downloadAction: ReactNode; blocked: boolean;
  files: (signal: AbortSignal) => Promise<WebsiteFile[]>;
}) {
  const editor = useRepositoryEditor(project, undefined, true);
  const repositoryLink = !editor.blocked && <a className="secondary" href={editor.existing || "https://github.com/new"} rel="noreferrer">
    {editor.existing ? "Open repository" : "Create on GitHub"}<ExternalLink size={14} aria-hidden="true" />
  </a>;
  return <section className="project-github" aria-labelledby="project-github-status">
    <div className="project-github-overview">
      <span className="project-github-mark"><GitHubMark size={38} aria-hidden="true" /></span>
      <h3 id="project-github-status">{editor.blocked ? "Review repository link" : editor.existing ? "Repository link saved" : "Link a GitHub repository"}</h3>
      <p className="project-github-help">Project <strong>{editor.name}</strong> · Links stay in this browser</p>
    </div>
    <PushControl project={project} repository={editor.existing} files={files}
      blocked={blocked || editor.blocked || editor.dirty || editor.busy || editor.confirm || !!project.awaitingBuild}/>
    <div className="project-github-repository">
      <ProjectToolTabs label="Repository options" tabs={[
        { title: "Repository", content: <RepositoryForm panel editor={editor} extra={repositoryLink} /> },
        { title: "Upload files", content: <>
          <p>Extract the website ZIP, then use Add file → Upload files in your GitHub repository.</p>
          <div className="project-panel-actions">{downloadAction}{repositoryLink}</div>
        </> },
      ]} />
    </div>
  </section>;
}

export default function ProjectToolsPanel({ report, previewLoadFailed, preparePublish, tool, project, site, viewport, dialog, previewPath, fileCount, shareAnchor, headerAnchor, navigationWarning, onClose, onOpen, onPreview, onUpdate, onChat, onChecklist, onTeam }: Props) {
  const { loadProjects } = useProjectStorage();
  const { scope: noticeScope } = useNotificationIdentity();
  const shareField = useRef<HTMLInputElement>(null);
  const shareQrDialog = useRef<HTMLDialogElement>(null);
  const moreShareButton = useRef<HTMLButtonElement>(null);
  const emailButton = useRef<HTMLButtonElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const previousShareView = useRef<ShareView>("overview");
  const previousShareHeight = useRef<number | undefined>(undefined);
  const [shareView, setShareView] = useState<ShareView>("overview");
  const [shareQrOpen, setShareQrOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [needsPublishingAccess, setNeedsPublishingAccess] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const publishingRequest = useRef(false);
  const [downloading, setDownloading] = useState(false);
  const [access, setAccess] = useState<"checking" | "ready" | "login" | "denied" | "unknown">("checking");
  const [verified, setVerified] = useState("");
  const [snapshotLink, setSnapshotLink] = useState("");
  const open = useRef(true);
  useLayoutEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  useEffect(() => {
    if (tool !== "publish") return;
    const request = new AbortController();
    setAccess("checking");
    setVerified("");
    setSnapshotLink("");
    fetch("/api/published", { cache: "no-store", redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(7000)]) }).then(response => {
      if (request.signal.aborted) return;
      setAccess(response.ok ? "ready" : response.status === 401 ? "login" : response.status === 403 ? "denied" : "unknown");
      setNeedsPublishingAccess(response.status === 401);
    }).catch(() => { if (!request.signal.aborted) setAccess("unknown"); });
    return () => request.abort();
  }, [tool, project.id]);
  const downloadRequest = useRef(false);

  const projectInfo = tool === "more";
  const projectDrawer = tool === "projects";
  const fromToolbar = tool !== "publish" && Boolean(headerAnchor) && !projectInfo && !projectDrawer;
  const anchor = projectInfo || tool==="publish" ? undefined : headerAnchor ?? shareAnchor;
  useProjectPopover(dialog, anchor, fromToolbar || tool === "share",
    fromToolbar ? "toolbar" : "modal", tool === "repository" ? 420 : 405);

  const close = useCallback(() => {
    if (!publishingRequest.current) closeAnimatedPanel(dialog.current, onClose);
  }, [dialog, onClose]);

  function guardProjectNavigation(event: { preventDefault: () => void }) {
    if (navigationWarning) event.preventDefault();
  }

  useLayoutEffect(() => {
    const previous = previousShareView.current;
    if (previous === shareView) return;
    previousShareView.current = shareView;
    const startHeight = previousShareHeight.current;
    previousShareHeight.current = undefined;
    const panel = dialog.current;
    const activePane = panel?.querySelector('.project-share-view[data-active="true"]');
    if (activePane?.contains(document.activeElement)) return;
    const focusTarget = shareView === "overview" ? (previous === "email" ? emailButton : moreShareButton) : backButton;
    focusTarget.current?.focus({ preventScroll: true });

    const endHeight = panel?.offsetHeight;
    if (!panel || !startHeight || !endHeight || startHeight === endHeight) return;
    if (document.documentElement.dataset.motion === "Reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const resize = panel.animate([{ height: `${startHeight}px` }, { height: `${endHeight}px` }], {
      duration: 200,
      easing: getComputedStyle(panel).getPropertyValue("--project-panel-easing").trim(),
    });
    return () => resize.cancel();
  }, [dialog, shareView]);

  useEffect(() => {
    if (!fromToolbar) return;

    function dismissOutside(event: PointerEvent) {
      if (!(event.target instanceof Element) || dialog.current?.contains(event.target) || event.target.closest("[data-project-header-tool]")) return;
      close();
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      close();
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [close, dialog, fromToolbar]);

  if (projectDrawer) return <dialog ref={dialog} id="project-tool-panel" className="project-tool-panel workspace-sidebar-dialog"
    aria-label="Workspace navigation" onCancel={(event) => { event.preventDefault(); close(); }}
    onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="sidebar">
      <WorkspaceNavigation projects={loadProjects().projects} activeProjectId={project.id} emptyMessage="No drafts yet"
        onBuildNavigate={guardProjectNavigation}
        onNewProjectNavigate={guardProjectNavigation}
        onSettingsNavigate={guardProjectNavigation}
        onProjectNavigate={(event, id) => {
          if (id === project.id) {
            event.preventDefault();
            close();
          } else {
            guardProjectNavigation(event);
          }
        }}>
        {navigationWarning && <p className="workspace-navigation-warning" role="status">{navigationWarning}</p>}
      </WorkspaceNavigation>
    </div>
    <button type="button" className="secondary workspace-sidebar-close sr-only focus:not-sr-only" onClick={close}>Close navigation</button>
  </dialog>;

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const publication = project.publishedSite && /^[a-f0-9]{32}$/.test(project.publishedSite) ? `/published/${project.publishedSite}` : "";
  const link = `${origin}${publication || previewPath}`;
  const customShareUrl = project.shareWebsiteUrl && publicWebsiteAddress(project.shareWebsiteUrl);
  const qrLink = customShareUrl || (publication && link);
  const showingQr = tool === "qr" || shareQrOpen;
  const actionLink = showingQr && qrLink ? qrLink : link;
  const localOrigin = origin && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname);

  async function copyLink() {
    setFeedback(await copyWebsiteLink(actionLink, shareField.current) ? "Link copied." : "Link selected. Use your copy shortcut.");
  }

  async function filesForGitHub(signal: AbortSignal) {
    const bundle = project.websiteCode ?? await loadWebsiteFiles(site, viewport.current?.querySelector("article") ?? null, signal);
    const favicon = websiteFavicon(project.favicon);
    if (!favicon) return bundle;
    return Promise.all(bundle.map(async file => file.path === "index.html" && "text" in file
      ? { path: file.path, text: await insertFavicon(file.text, favicon) } : file));
  }

  async function downloadSite() {
    if (downloadRequest.current) return;
    downloadRequest.current = true;
    setDownloading(true);
    setFeedback("");
    try {
      const bundle = project.websiteCode ?? await loadWebsiteFiles(site, viewport.current?.querySelector("article") ?? null);
      await downloadWebsiteFiles(project.name, bundle, project.favicon, project.websiteFolders);
      setFeedback("Website ZIP ready.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "The website ZIP could not be created.");
    } finally {
      downloadRequest.current = false;
      setDownloading(false);
    }
  }

  async function publish() {
    if (publishingRequest.current || access === "checking" || access === "denied" || access === "login") return;
    publishingRequest.current = true;
    setPublishing(true);
    setFeedback("");
    setNeedsPublishingAccess(false);
    setVerified("");
    setSnapshotLink("");
    try {
      if (preparePublish && !preparePublish()) {
        setFeedback("Publish paused. Check that your latest changes are saved, then try again.");
        return;
      }
      const favicon = websiteFavicon(project.favicon);
      const snapshot = project.websiteCode || favicon ? { site, files: project.websiteCode, favicon } : site;
      const response = await fetch("/api/published", { method: "POST", redirect: "error", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(45000), body: JSON.stringify(snapshot) });
      if (!open.current) return;
      if (response.status === 403) setAccess("denied");
      if (response.status === 401) {
        setAccess("login");
        setPublishNotification(noticeScope, project.id, true);
        playWorkspaceTone("sound", undefined, "projects", noticeScope);
        setNeedsPublishingAccess(true);
        setFeedback("Sign in as the platform owner to publish.");
        return;
      }
      const result = await response.json();
      if (!response.ok || typeof result.id !== "string" || !/^[a-f0-9]{32}$/.test(result.id)) {
        setPublishNotification(noticeScope, project.id, true);
        playWorkspaceTone("sound", undefined, "projects", noticeScope);
        setFeedback(typeof result.error === "string" ? result.error : "Publishing failed. Please try again.");
        return;
      }
      if (!open.current) return;
      const previous = loadProjects().projects.find(item => item.id === project.id);
      const publishedURL = "/published/" + result.id;
      if (!previous || previous.trashed || previous.publishedSite !== project.publishedSite ||
          previous.name !== project.name || previous.prompt !== project.prompt || previous.favicon !== project.favicon ||
          !sameWebsiteFiles(previous.websiteCode, project.websiteCode)) {
        setFeedback("This snapshot was published, but your project changed. Reopen it before publishing again.");
        setSnapshotLink(publishedURL);
        return;
      }
      const saved = onUpdate({ publishedSite: result.id });
      if (!saved) setSnapshotLink(publishedURL);
      setPublishNotification(noticeScope, project.id, !saved);
      addWorkspaceNotice(noticeScope, { topic: "projects", title: "Website published", detail: project.name, projectId: project.id });
      setFeedback(saved ? "Published. Checking the public page…" : "Published. Copy the link now because this browser could not save it.");
      let live = false;
      try {
        const page = await fetch(publishedURL, { credentials: "omit", redirect: "error", cache: "no-store",
          signal: AbortSignal.timeout(10_000) });
        live = page.ok && (await page.text()).includes('data-publication="' + result.id + '"');
      } catch { /* The snapshot may be live even if verification was interrupted. */ }
      if (!open.current) return;
      if (saved) setFeedback("");
      setVerified(live ? "Published and verified at the public link." : "Snapshot saved. Open the link to check it before sharing.");
      setPublishNotification(noticeScope, project.id, !saved || !live);
    } catch {
      setPublishNotification(noticeScope, project.id, true);
      setFeedback("The publishing server could not be reached. Please try again.");
    } finally {
      publishingRequest.current = false;
      setPublishing(false);
    }
  }

  function switchShareView(next: ShareView) {
    const panel = dialog.current;
    if (!panel?.open || panel.dataset.closing || next === shareView) return;
    previousShareHeight.current = panel.offsetHeight;
    setShareView(next);
  }

  function closeShareQr(afterClose?: () => void) {
    if (shareQrDialog.current?.dataset.closing) return;
    closeAnimatedPanel(shareQrDialog.current, () => {
      setShareQrOpen(false);
      if (afterClose) afterClose();
      else dialog.current?.querySelector<HTMLButtonElement>('button[data-service="qr"]')?.focus({ preventScroll: true });
    });
  }

  const linkActions = <div className="project-panel-link">
    <label htmlFor={showingQr ? "project-qr-url" : "project-share-url"}>{showingQr && customShareUrl ? "Website link" : publication ? "Published website link" : "Private preview link"}</label>
    <input ref={shareField} id={showingQr ? "project-qr-url" : "project-share-url"} readOnly value={actionLink} onFocus={(event) => event.currentTarget.select()} />
    <div className="project-panel-actions">
      <button type="button" className="secondary" onClick={copyLink}><Copy size={15} aria-hidden="true" />Copy link</button>
      {publication || (showingQr && qrLink)
        ? <a className="secondary" href={actionLink}><ExternalLink size={15} aria-hidden="true" />Open website</a>
        : <button type="button" className="secondary" onClick={onPreview}><Monitor size={15} aria-hidden="true" />Open preview</button>}
    </div>
  </div>;
  const acceptance = project.workspace.plan.sections.find(({ title }) => title === "Acceptance checks")?.items ?? [];
  const steps = workspaceSteps(project.workspace);
  const completed = project.workspace.completedSteps ?? [];
  const downloadAction = <button type="button" className="secondary" disabled={downloading} onClick={() => void downloadSite()}>
    <ArrowDownToLine size={16} aria-hidden="true" />{downloading ? "Preparing ZIP…" : "Download project"}
  </button>;
  const qrContent = qrLink ? <>
    <p>{localOrigin && !customShareUrl ? "This localhost address opens on this computer. Scanning from a phone requires a website address the phone can reach."
      : "Scan this code with your phone’s camera to open the published website."}</p>
    <WebsiteQr url={qrLink} />
    <strong className="project-qr-name">{project.name}</strong>
    {linkActions}
  </> : <>
    <p>Publish this project to create its website address and QR code.</p>
    <button type="button" className="secondary project-publish-button" onClick={() => shareQrOpen ? closeShareQr(() => onOpen("publish")) : onOpen("publish")}>Publish website</button>
  </>;

  return <><dialog ref={dialog} id="project-tool-panel" className="project-tool-panel" data-publish={tool==="publish"} data-share={tool === "share"} data-toolbar-panel={fromToolbar} data-project-info={projectInfo} data-qr={tool === "qr"} data-github={tool === "repository"} aria-busy={publishing || undefined} aria-labelledby="project-tool-title" onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="project-tool-card">
      <header>
        {tool === "share" ? <div className="project-share-heading" data-detail={shareView !== "overview"}>
          <button ref={backButton} type="button" className="icon-button project-share-back" aria-label="Back to Share project" inert={shareView === "overview"} onClick={() => switchShareView("overview")}><ChevronLeft size={19} aria-hidden="true" /></button>
          <h2 id="project-tool-title">{shareView === "email" ? "Choose email service" : shareView === "more" ? "More sharing options" : titles.share}</h2>
        </div>
          : <h2 id="project-tool-title">{tool === "qr" && <Smartphone size={17} aria-hidden="true" />}{titles[tool]}</h2>}
        <button type="button" className="icon-button" aria-label="Close panel" disabled={publishing} onClick={() => close()}><X size={18} aria-hidden="true" /></button>
      </header>
      <div className={tool === "share" ? "project-share-body" : "project-tool-content"}>
        {tool === "share" && <ProjectShare onTeam={onTeam} name={project.name} description={siteDescription(site)} link={link} published={Boolean(publication)}
          publicLink={project.shareWebsiteUrl} view={shareView} moreButton={moreShareButton} emailButton={emailButton} onView={switchShareView} onSaveLink={(shareWebsiteUrl) => onUpdate({ shareWebsiteUrl })}
          onRename={(name) => onUpdate({ name })} onPublish={() => onOpen("publish")} onQr={(trigger) => {
            trigger.focus({ preventScroll: true });
            setFeedback("");
            setShareQrOpen(true);
          }} />}
        {tool === "repository" && <ProjectRepository files={filesForGitHub} blocked={!!navigationWarning} key={project.id} project={project} downloadAction={downloadAction} />}
        {(tool === "storage" || tool === "domains") && <>
          <dl className="project-panel-list">
            <div><dt><Folder size={16} aria-hidden="true" />Project</dt><dd className="wrap-anywhere">{project.name}</dd></div>
          </dl>
          <ProjectToolTabs label="App hosting" initialTab={tool === "domains" ? "Domains" : undefined} tabs={[
            { title: "Current hosting", content: <>
              <dl className="project-panel-list"><div><dt>Hosting status</dt><dd>{publication ? "Published on this server" : "Unpublished"}</dd></div></dl>
              {localOrigin && <p>This server runs on your computer. Published links are local.</p>}
              {publication && linkActions}
              <div className="project-panel-actions">
                <button type="button" className="secondary" onClick={() => onOpen("publish")}>{publication ? "Update publication" : "Publish website"}</button>
                {publication ? <button type="button" className="secondary" onClick={() => onOpen("share")}>Share website</button>
                  : <button type="button" className="secondary" onClick={onPreview}><Monitor size={15} aria-hidden="true" />Open project preview</button>}
              </div>
            </> },
            { title: "Domains", content: <ProjectDomain destination={localOrigin ? undefined : publication} address={customShareUrl || undefined} previewPath={previewPath} onSave={(shareWebsiteUrl) => onUpdate({ shareWebsiteUrl })} /> },
            { title: "Host elsewhere", content: <>
              <p>Extract the website ZIP and upload its contents to a static hosting provider. Keep index.html at the root.</p>
              {downloadAction}
            </> },
          ]} />
        </>}
        {tool === "publish" && <ProjectToolTabs label="Publish" tabs={[
          { title: "Publish", content: <>
        <PublishReview project={project} previewReport={report} previewLoadFailed={previewLoadFailed}/>
        <p role="status" className="publish-access">{access === "checking" ? "Checking publishing access…"
          : access === "denied" ? "Publishing requires owner access. You can still preview or download your files."
          : access === "login" ? "Sign in to publish this version."
          : access === "unknown" ? "Could not check access. Publishing will check again."
          : "Publishing creates a public link to this version."}</p>
        {verified && <p role="status">{verified}</p>}
        {snapshotLink && <a href={snapshotLink} rel="noopener noreferrer" target="_blank">Open published snapshot</a>}
            {localOrigin && <p>This server runs on your computer. The published link is local.</p>}
            {publication && linkActions}
            <button type="button" className="secondary project-publish-button" disabled={publishing || access === "checking" || access === "denied" || access === "login"} onClick={publish}><Rocket size={16} aria-hidden="true" />{publishing ? "Publishing…" : publication ? "Publish current preview" : "Publish preview"}</button>
          </> },
          { title: "Website link", content: publication ? <>
            {linkActions}
            <button type="button" className="secondary" disabled={publishing} onClick={() => onOpen("share")}>Share website</button>
          </> : <p>Publish the preview to create a website link.</p> },
        ]} />}
        {tool === "history" && <>
          <div className="project-panel-history">
            {(project.workspace.turns.length ? project.workspace.turns : [project.workspace.plan]).map((turn, index) => <details key={index}><summary>{turn.question || "Initial build plan"}</summary><DemoPlanSections turn={turn} /></details>)}
          </div>
          <button type="button" className="secondary" onClick={onChat}>Open chat</button>
        </>}
        {tool === "plan" && <div className="project-panel-plan"><DemoPlanSections turn={project.workspace.plan} /></div>}
        {tool === "checks" && <>
          <p>{completed.length} of {steps.length} build steps checked off.</p>
          {acceptance.length > 0 && <ul className="project-acceptance">{acceptance.map((item) => <li key={item}>{item}</li>)}</ul>}
          <button type="button" className="secondary" onClick={onChecklist}><Check size={15} aria-hidden="true" />Open build checklist</button>
        </>}
        {projectInfo && <ProjectInfo project={project} fileCount={fileCount} publishedLink={publication ? link : undefined} local={Boolean(localOrigin)} onUpdate={onUpdate} onPreview={onPreview} onOpenDomains={() => onOpen("domains")} actions={<ProjectToolTabs label="Project tools" tabs={[
          { title: "Project", content: <div className="project-panel-actions">
            {downloadAction}
            <button type="button" className="secondary" onClick={() => onOpen("source")}>Website code</button>
            <button type="button" className="secondary" onClick={() => onOpen("repository")}>GitHub integration</button>
            <button type="button" className="secondary" onClick={() => onOpen("storage")}>App hosting</button>
            <button type="button" className="secondary" onClick={() => onOpen("share")}>Share project</button>
          </div> },
          { title: "Workspace", content: <div className="project-panel-actions">
            <button type="button" className="secondary" onClick={() => downloadProject(project)}><ArrowDownToLine size={16} aria-hidden="true" />Download brief</button>
            <button type="button" className="secondary" onClick={() => downloadJson(project, "usebydev-project-data.json")}><ArrowDownToLine size={16} aria-hidden="true" />Export project data</button>
            <button type="button" className="secondary" onClick={() => onOpen("history")}>Chat history</button>
            <button type="button" className="secondary" onClick={() => onOpen("plan")}>Applied plan</button>
            <button type="button" className="secondary" onClick={() => onOpen("checks")}>Build checklist</button>
          </div> },
        ]} />} />}
        {tool === "qr" && qrContent}
        {tool !== "share" && feedback && <p className="project-tool-feedback" role="status">{feedback}</p>}
        {tool === "publish" && needsPublishingAccess && <a className="secondary" href={`/login?next=${encodeURIComponent(`/projects/${encodeURIComponent(project.id)}`)}`}>Sign in to publish</a>}
      </div>
    </div>
  </dialog>
  {tool === "share" && shareQrOpen && <ShareQrDialog dialog={shareQrDialog} onClose={() => closeShareQr()}>
    {qrContent}
    {feedback && <p className="project-tool-feedback" role="status">{feedback}</p>}
  </ShareQrDialog>}
  </>;
}
