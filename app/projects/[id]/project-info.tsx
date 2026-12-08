import { useRef, useState } from "react";
import type { ChangeEvent, FormEvent, ReactNode } from "react";
import { Check, Copy, Earth, ExternalLink, ImagePlus, Link2, Monitor, Pencil } from "lucide-react";
import { projectPlatforms } from "../../build/project-data";
import type { Project } from "../../build/project-data";
import { createWebsiteFavicon, websiteFavicon } from "../website-favicon";
import { copyWebsiteLink, publicWebsiteAddress } from "./project-share";

type Props = {
  project: Project;
  fileCount?: number;
  publishedLink?: string;
  local: boolean;
  onUpdate: (changes: Partial<Pick<Project, "name" | "favicon">>) => boolean;
  onOpenDomains: () => void;
  onPreview: () => void;
  actions: ReactNode;
};

export default function ProjectInfo({ project, fileCount, publishedLink, local, onUpdate, onOpenDomains, onPreview, actions }: Props) {
  const [nameDraft, setNameDraft] = useState<string>();
  const [feedback, setFeedback] = useState("");
  const [readingIcon, setReadingIcon] = useState(false);
  const [copiedLink, setCopiedLink] = useState("");
  const renameButton = useRef<HTMLButtonElement>(null);
  const iconInput = useRef<HTMLInputElement>(null);
  const address = publicWebsiteAddress(project.shareWebsiteUrl ?? "");
  const link = address || publishedLink;
  const icon = websiteFavicon(project.favicon);
  const chooseIcon = () => iconInput.current?.click();
  const platforms = projectPlatforms(project).map(({ id, name }) => id === "web" ? "Web" : name);

  function closeRename() {
    setNameDraft(undefined);
    requestAnimationFrame(() => renameButton.current?.focus());
  }

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = nameDraft?.trim();
    if (!name) return;
    setFeedback(onUpdate({ name }) ? "Project name updated." : "Project name updated for this visit.");
    closeRename();
  }

  async function copyLink() {
    if (!link) return;
    const copied = await copyWebsiteLink(link, null);
    setCopiedLink(copied ? link : "");
    setFeedback(copied ? "Website link copied." : "Open the website to copy its address.");
  }

  async function updateIcon(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setReadingIcon(true);
    setFeedback("");
    try {
      const favicon = await createWebsiteFavicon(file);
      if (input.isConnected) setFeedback(onUpdate({ favicon }) ? "Favicon saved." : "Favicon saved for this visit.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "The favicon could not be loaded.");
    } finally {
      setReadingIcon(false);
    }
  }

  return <div className="project-info">
    <section aria-labelledby="project-info-name">
      <h3 id="project-info-name">Project name</h3>
      {nameDraft === undefined ? <div className="project-info-row">
        <span className="project-info-name">{project.name}</span>
        <button ref={renameButton} type="button" className="icon-button project-info-icon" aria-label="Edit project name" onClick={() => { setFeedback(""); setNameDraft(project.name); }}><Pencil size={17} aria-hidden="true" /></button>
      </div> : <form className="project-panel-link" onSubmit={saveName}>
        <input aria-labelledby="project-info-name" autoFocus required maxLength={200} value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} />
        <div className="project-panel-actions"><button type="submit" className="secondary" disabled={!nameDraft.trim()}>Save name</button><button type="button" className="secondary" onClick={closeRename}>Cancel</button></div>
      </form>}
    </section>
    <section aria-labelledby="project-info-link">
      <h3 id="project-info-link">{link ? "Website link" : "Link after publishing"}</h3>
      <div className="project-info-row">
        {link ? <a className="project-info-address" href={link} rel="noreferrer"><ExternalLink size={16} aria-hidden="true" /><span>{link.replace(/^https?:\/\//, "")}</span></a>
          : <span className="project-info-muted">Available after publishing</span>}
        {link && <button type="button" className="icon-button project-info-icon" aria-label="Copy website link" onClick={() => void copyLink()}>{copiedLink === link ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}</button>}
        <button type="button" className="icon-button project-info-icon" aria-label="Open project preview" onClick={onPreview}><Monitor size={17} aria-hidden="true" /></button>
      </div>
    </section>
    <section aria-labelledby="project-info-domain">
      <h3 id="project-info-domain">Domain</h3>
      {address ? <a className="project-info-address" href={address} rel="noreferrer"><ExternalLink size={16} aria-hidden="true" /><span>{new URL(address).hostname}</span></a>
        : <p className="project-info-muted">No public website address set.</p>}
      <button type="button" className="secondary" onClick={onOpenDomains}><Link2 size={15} aria-hidden="true" />{address ? "Manage domain" : "Connect domain"}</button>
    </section>
    <section aria-labelledby="project-info-favicon">
      <h3 id="project-info-favicon">Favicon</h3>
      <div className="project-info-favicon">
        <button type="button" className="icon-button project-info-favicon-tile" data-has-icon={Boolean(icon)} disabled={readingIcon} aria-label="Choose favicon image" onClick={chooseIcon}>
          {icon ? <img src={icon} alt="Current favicon" width={32} height={32} /> : <Earth size={28} aria-hidden="true" />}
          <span className="project-info-favicon-badge" aria-hidden="true"><ImagePlus size={13} /></span>
        </button>
        <input ref={iconInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => void updateIcon(event)} />
        <button type="button" className="secondary" disabled={readingIcon} onClick={chooseIcon}>{readingIcon ? "Preparing favicon…" : icon ? "Change favicon" : "Add favicon"}</button>
      </div>
      <p>Square images work best. The favicon appears in the preview, website ZIP, and next publication.</p>
    </section>
    <section aria-labelledby="project-info-summary">
      <h3 id="project-info-summary">At a glance</h3>
      <dl>
        <dt>Platforms</dt><dd>{platforms.join(", ") || "None selected"}</dd>
        <dt>Files</dt><dd>{fileCount ?? "Unavailable"}</dd>
        <dt>Published</dt><dd>{publishedLink ? local ? "Published locally" : "Published" : "Not published yet"}</dd>
      </dl>
      <details className="project-info-actions"><summary>More project tools</summary>{actions}</details>
    </section>
    {feedback && <p className="project-info-feedback" role="status">{feedback}</p>}
  </div>;
}
