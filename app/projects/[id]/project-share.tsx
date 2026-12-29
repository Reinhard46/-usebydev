"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { FormEvent, RefObject } from "react";
import Image from "next/image";
import { Check, ChevronRight, Copy, Ellipsis, ExternalLink, Mail, Pencil, UsersRound } from "lucide-react";
import ProjectShareOptions from "./project-share-options";
import ProjectEmailOptions from "./project-email-options";

export async function copyWebsiteLink(link: string, field: HTMLInputElement | null) {
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch {
    field?.focus();
    field?.select();
    return false;
  }
}

export function publicWebsiteAddress(value: string, preview?: URL) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return;
    if (preview && url.origin === preview.origin && url.pathname === preview.pathname) return;
    const host = url.hostname.replace(/\.$/, "");
    if (host.startsWith("[")) return /^\[[23][0-9a-f]{3}:/.test(host) ? url.href : undefined;
    if (!host.includes(".") || host.endsWith(".localhost") || host.endsWith(".local")) return;

    if (/^\d+(?:\.\d+){3}$/.test(host)) {
      const [first, second] = host.split(".").map(Number);
      if ([0, 10, 127].includes(first) || first >= 224 ||
        (first === 100 && second >= 64 && second <= 127) || (first === 169 && second === 254) ||
        (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168)) return;
    }
    return url.href;
  } catch {
    return;
  }
}

export type ShareView = "overview" | "more" | "email";

function focusShareAddressControl(control: HTMLElement | null) {
  if (!control?.isConnected || control.closest("[inert]")) return;
  const reducedMotion = document.documentElement.dataset.motion === "Reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "instant" : "smooth" });
}

type Props = {
  name: string;
  description: string;
  link: string;
  published: boolean;
  publicLink?: string;
  view: ShareView;
  moreButton: RefObject<HTMLButtonElement | null>;
  emailButton: RefObject<HTMLButtonElement | null>;
  onView: (view: ShareView) => void;
  onSaveLink: (link?: string) => boolean;
  onRename: (name: string) => boolean;
  onPublish: () => void;
  onTeam: () => void;
  onQr: (trigger: HTMLButtonElement) => void;
};

export default function ProjectShare({ name, description, link, published, publicLink, view, moreButton, emailButton, onView, onSaveLink, onRename, onPublish, onTeam, onQr }: Props) {
  const linkField = useRef<HTMLInputElement>(null);
  const renameButton = useRef<HTMLButtonElement>(null);
  const addressField = useRef<HTMLInputElement>(null);
  const overviewAddressButton = useRef<HTMLButtonElement>(null);
  const addressOpener = useRef<HTMLElement | null>(null);
  const copying = useRef(false);
  const [nameDraft, setNameDraft] = useState<string>();
  const [addressDraft, setAddressDraft] = useState<string>();
  const [addressError, setAddressError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [copyConfirmation, setCopyConfirmation] = useState<{ link: string; view: ShareView }>();
  const [socialFeedback, setSocialFeedback] = useState("");
  const addressEditing = addressDraft !== undefined;
  const shareAddress = (publicLink && publicWebsiteAddress(publicLink)) || (published && publicWebsiteAddress(link));
  const currentLink = shareAddress || link;
  const copied = copyConfirmation?.link === currentLink && copyConfirmation.view === view;
  const encodedLink = encodeURIComponent(shareAddress || "");
  const destinations = [
    { name: "WhatsApp", style: "whatsapp", href: encodedLink ? `https://web.whatsapp.com/send?text=${encodedLink}` : "https://web.whatsapp.com/", copy: true },
    { name: "Facebook", style: "facebook", href: encodedLink ? `https://www.facebook.com/sharer/sharer.php?u=${encodedLink}` : "https://www.facebook.com/" },
    { name: "X", style: "x", href: `https://twitter.com/intent/tweet${encodedLink ? `?url=${encodedLink}` : ""}` },
    { name: "Instagram", style: "instagram", href: "https://www.instagram.com/direct/inbox/", copy: true },
    { name: "TikTok", style: "tiktok", href: "https://www.tiktok.com/messages", copy: true },
  ] as const;

  useEffect(() => {
    if (!copyConfirmation) return;
    const timeout = window.setTimeout(() => setCopyConfirmation(undefined), 3500);
    return () => window.clearTimeout(timeout);
  }, [copyConfirmation]);

  useLayoutEffect(() => {
    if (addressEditing) {
      focusShareAddressControl(addressField.current);
    } else {
      focusShareAddressControl(addressOpener.current);
      addressOpener.current = null;
    }
  }, [addressEditing, view]);

  function closeNameEditor() {
    setNameDraft(undefined);
    requestAnimationFrame(() => renameButton.current?.focus());
  }

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = nameDraft?.trim();
    if (!nextName) return;
    setFeedback(onRename(nextName) ? "Project name updated." : "Project name updated for this visit.");
    closeNameEditor();
  }

  function editShareAddress() {
    if (addressEditing) {
      focusShareAddressControl(addressField.current);
      return;
    }
    addressOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setAddressDraft(shareAddress || "");
  }

  function closeAddressEditor() {
    setAddressDraft(undefined);
    setAddressError("");
  }

  function editAddressFromSharingOptions() {
    editShareAddress();
    addressOpener.current = overviewAddressButton.current;
    onView("overview");
  }

  function saveShareAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = publicWebsiteAddress(addressDraft?.trim() ?? "", published ? undefined : new URL(link));
    if (!address) {
      setAddressError("Enter the address of a public website.");
      return;
    }
    const saved = onSaveLink(address);
    closeAddressEditor();
    setSocialFeedback("");
    setFeedback(saved ? "Share link saved." : "Share link saved for this visit.");
  }

  async function copyLink(destination: string) {
    const copied = await copyWebsiteLink(currentLink, linkField.current);
    const message = copied ? "Link copied." : "Link selected. Use your copy shortcut.";
    return `${message} Paste it in ${destination}.`;
  }

  async function copyShareLink() {
    if (copying.current) return;
    copying.current = true;
    setCopyConfirmation(undefined);
    setFeedback("");
    try {
      if (await copyWebsiteLink(currentLink, linkField.current)) setCopyConfirmation({ link: currentLink, view });
      else setFeedback("Link selected. Use your copy shortcut.");
    } finally {
      copying.current = false;
    }
  }

  const copyButton = <button type="button" className="secondary project-share-copy" data-copied={copied} onClick={copyShareLink}>
    {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? "Copied" : "Copy link"}
  </button>;
  const shareFeedback = <p role="status" className="project-tool-feedback">
    {copied ? <span className="sr-only">Link copied.</span> : feedback}
  </p>;

  function shareAddressEditor(location: "overview" | "email") {
    const fieldId = `project-share-public-url-${location}`;
    const form = <form id={`${fieldId}-form`} className="project-panel-link" onSubmit={saveShareAddress} onKeyDown={(event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeAddressEditor();
    }}>
      <label htmlFor={fieldId}>Public website address</label>
      <input ref={view === location ? addressField : undefined} id={fieldId} type="url" value={addressDraft ?? ""} required
        placeholder="https://example.com" aria-invalid={Boolean(addressError)} aria-describedby={addressError ? `${fieldId}-error` : undefined}
        onChange={(event) => { setAddressDraft(event.target.value); setAddressError(""); }} />
      {addressError && <p id={`${fieldId}-error`} role="alert">{addressError}</p>}
      <div className="project-panel-actions">
        <button type="submit" className="secondary project-share-save-address">Save share link</button>
        <button type="button" className="secondary" onClick={closeAddressEditor}>Cancel</button>
      </div>
    </form>;
    if (shareAddress && !addressEditing) return null;
    return <div className="project-share-address-note project-share-address-editor">
      {!shareAddress && <div className="project-share-address-reveal project-share-address-summary" data-open={!addressEditing} inert={addressEditing} aria-hidden={addressEditing}>
        <div className="project-share-address-prompt">
          <p>Add a public address so others can open your site.</p>
          <button ref={location === "overview" ? overviewAddressButton : undefined} type="button" className="secondary" aria-expanded={addressEditing} aria-controls={`${fieldId}-form`} onClick={(event) => {
            event.currentTarget.focus({ preventScroll: true });
            editShareAddress();
          }}>Add website address</button>
        </div>
      </div>}
      <div className="project-share-address-reveal" data-open={addressEditing} inert={!addressEditing} aria-hidden={!addressEditing}>
        <div>{form}</div>
      </div>
    </div>;
  }

  const previewCard = <>
      <span className="project-share-preview-mark" aria-hidden="true">{Array.from(name.trim())[0]?.toUpperCase() || "W"}</span>
      <span className="project-share-preview-text">
        <small>{published ? "Published website" : "Private preview"}</small>
        <strong>{name}</strong>
        <span>{description}</span>
      </span>
  </>;

  const overview = <>
    {published ? <a className="project-share-preview" href={link} rel="noreferrer" aria-label="Open website">
      {previewCard}<ExternalLink size={15} aria-hidden="true" />
    </a> : <div className="project-share-preview">{previewCard}</div>}
    {nameDraft === undefined ? <button ref={renameButton} type="button" className="secondary" onClick={() => {
      setNameDraft(name);
      setFeedback("");
    }}><Pencil size={16} aria-hidden="true" />Change name</button> : <form className="project-panel-link" onSubmit={saveName}>
      <label htmlFor="project-share-name">Project name</label>
      <input id="project-share-name" autoFocus value={nameDraft} maxLength={200} required onChange={(event) => setNameDraft(event.target.value)} />
      <div className="project-panel-actions">
        <button type="submit" className="secondary" disabled={!nameDraft.trim()}>Save name</button>
        <button type="button" className="secondary" onClick={closeNameEditor}>Cancel</button>
      </div>
    </form>}
    <section className="project-share-section" aria-labelledby="project-share-destinations">
      <h3 id="project-share-destinations">Share to</h3>
      <div className="project-share-targets">
        {destinations.map((destination) => {
          const label = `Share on ${destination.name}`;
          return <a key={destination.name} data-service={destination.style} href={destination.href} aria-label={label} rel="noreferrer"
            onClick={shareAddress && "copy" in destination ? async () => setSocialFeedback(await copyLink(destination.name)) : undefined}>
            <span className="project-share-target-icon" aria-hidden="true">
              <Image src={`/social/${destination.style}.svg`} width={23} height={23} alt="" />
            </span>
            <span>{destination.name}</span>
          </a>;
        })}
      </div>
      {socialFeedback && <p role="status">{socialFeedback}</p>}
      {shareAddressEditor("overview")}
      {!published && <button type="button" className="secondary project-publish-button" onClick={onPublish}><ExternalLink size={15} aria-hidden="true" />Publish website</button>}
    </section>
    <div className="project-panel-link project-share-link">
      <label htmlFor="project-share-url-overview">{published || shareAddress ? "Website link" : "Private preview link"}</label>
      <input ref={linkField} id="project-share-url-overview" readOnly value={currentLink} onFocus={(event) => event.currentTarget.select()} />
      {copyButton}
      {(shareAddress || publicLink) && <div className="project-panel-actions">
        {shareAddress && <button type="button" className="secondary" onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          editShareAddress();
        }}><Pencil size={16} aria-hidden="true" />Change share link</button>}
        {publicLink && <button type="button" className="secondary" onClick={() => {
          onSaveLink(undefined);
          setAddressDraft(undefined);
          setAddressError("");
          setSocialFeedback("");
          setFeedback("Custom share link removed.");
        }}>Use project link</button>}
      </div>}
      <button ref={emailButton} className="secondary project-share-more-button" type="button" onClick={() => onView("email")}>
        <Mail size={16} aria-hidden="true" />Email<ChevronRight size={15} aria-hidden="true" />
      </button>
      <button type="button" className="secondary project-share-more-button" onClick={onTeam}>
        <UsersRound size={16} aria-hidden="true" />Team members<ChevronRight size={15} aria-hidden="true" />
      </button>
      <button ref={moreButton} className="secondary project-share-more-button" type="button" onClick={() => onView("more")}>
        <Ellipsis size={16} aria-hidden="true" />More sharing options<ChevronRight size={15} aria-hidden="true" />
      </button>
      {shareFeedback}
    </div>
  </>;

  return <div className="project-share-views">
    <div className="project-tool-content project-share-scroll project-share-view" data-active={view === "overview"} inert={view !== "overview"} aria-hidden={view !== "overview"}>
      {overview}
    </div>
    <div className="project-tool-content project-share-scroll project-share-view" data-active={view === "email"} inert={view !== "email"} aria-hidden={view !== "email"}>
      {shareAddressEditor("email")}
      <ProjectEmailOptions name={name} description={description} address={shareAddress || undefined} />
    </div>
    <div className="project-tool-content project-share-scroll project-share-view" data-active={view === "more"} inert={view !== "more"} aria-hidden={view !== "more"}>
      <ProjectShareOptions name={name} address={shareAddress || undefined} shareLink={currentLink}
        onAddress={editAddressFromSharingOptions} onQr={onQr} onCopy={(field) => copyWebsiteLink(currentLink, field)} />
    </div>
  </div>;
}
