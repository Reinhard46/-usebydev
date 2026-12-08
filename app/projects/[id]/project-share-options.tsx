"use client";

import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { ArrowUpRight, Check, ChevronRight, Copy, Download, FileText, Globe, Mail, MessageSquare, QrCode, Share2, X } from "lucide-react";
import { closeAnimatedPanel } from "./project-popover";

type Props = {
  address?: string;
  shareLink: string;
  name: string;
  onAddress: () => void;
  onQr: (trigger: HTMLButtonElement) => void;
  onCopy: (field: HTMLInputElement | null) => Promise<boolean>;
};

type CopyStatus = "copied" | "manual";
type ShareSheet = { anchor: HTMLButtonElement } & (
  { kind: "system"; address: string } | { kind: "messages"; address?: string; copyStatus?: CopyStatus }
);

function escapeRtf(value: string) {
  return value.replace(/\r\n|\r|\n|[\\{}]|[^\x20-\x7e]/g, (character) => {
    if (/\r|\n/.test(character)) return "\\line ";
    if ("\\{}".includes(character)) return `\\${character}`;
    const code = character.charCodeAt(0);
    return `\\u${code > 32767 ? code - 65536 : code}?`;
  });
}

function pagesDocument(name: string, address: string) {
  const link = escapeRtf(address.replaceAll('"', "%22"));
  const rtf = String.raw`{\rtf1\ansi\deff0{\fonttbl{\f0 Helvetica;}}\uc1\f0\fs24{\b\fs36 ${escapeRtf(name)}}\par\par{\field{\*\fldinst HYPERLINK "${link}"}{\fldrslt ${escapeRtf(address)}}}}`;
  return `data:application/rtf;charset=utf-8,${encodeURIComponent(rtf)}`;
}

function DeviceShareSheet({ activeSheet, name, onAddress, onCopy, onClose }: Pick<Props, "name" | "onAddress" | "onCopy"> & { activeSheet: ShareSheet; onClose: () => void }) {
  const { anchor, address } = activeSheet;
  const messages = activeSheet.kind === "messages";
  const sheet = useRef<HTMLDialogElement>(null);
  const linkField = useRef<HTMLInputElement>(null);
  const [copyStatus, setCopyStatus] = useState<CopyStatus>();
  const displayedCopyStatus = copyStatus ?? (messages ? activeSheet.copyStatus : undefined);
  const [showMessages, setShowMessages] = useState(messages);
  useLayoutEffect(() => {
    const panel = sheet.current;
    if (!panel) return;
    const viewport = window.visualViewport;
    const padding = 12;
    const gap = 7;

    function placeSheet(element: HTMLDialogElement) {
      const trigger = anchor.getBoundingClientRect();
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? document.documentElement.clientWidth;
      const height = viewport?.height ?? window.innerHeight;
      const bottom = top + height;
      const panelWidth = Math.min(308, width - padding * 2);
      element.style.width = `${panelWidth}px`;
      const panelHeight = Math.min(element.scrollHeight + element.offsetHeight - element.clientHeight, height - padding * 2);
      const spaceBelow = bottom - padding - trigger.bottom - gap;
      const spaceAbove = trigger.top - top - padding - gap;
      const preferredTop = spaceBelow < panelHeight && spaceAbove > spaceBelow
        ? trigger.top - gap - panelHeight : trigger.bottom + gap;
      const panelTop = Math.max(top + padding, Math.min(preferredTop, bottom - padding - panelHeight));
      const centeredLeft = trigger.left + (trigger.width - panelWidth) / 2;
      const panelLeft = Math.max(left + padding, Math.min(centeredLeft, left + width - padding - panelWidth));
      element.style.left = `${panelLeft}px`;
      element.style.top = `${panelTop}px`;
      element.style.maxHeight = `${bottom - padding - panelTop}px`;
    }

    anchor.focus({ preventScroll: true });
    panel.showModal();
    const reposition = () => placeSheet(panel);
    reposition();
    window.addEventListener("resize", reposition);
    viewport?.addEventListener("resize", reposition);
    return () => {
      window.removeEventListener("resize", reposition);
      viewport?.removeEventListener("resize", reposition);
      panel.close();
    };
  }, [anchor]);

  function close(afterClose?: () => void) {
    if (sheet.current?.dataset.closing) return;
    closeAnimatedPanel(sheet.current, () => {
      onClose();
      afterClose?.();
    });
  }

  async function copyFor(destination: "clipboard" | "messages") {
    setCopyStatus(await onCopy(linkField.current) ? "copied" : "manual");
    setShowMessages(destination === "messages");
  }

  return <dialog ref={sheet} id={messages ? "project-text-message-sheet" : "project-system-share-sheet"} className="project-tool-panel project-share-modal project-device-share"
    aria-label={messages ? "Text message" : "Other sharing options"}
    onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <div className="project-tool-card">
      <header className="project-device-share-header">
        <button type="button" className="icon-button" aria-label={messages ? "Close text message" : "Close other sharing options"} onClick={() => close()}><X size={18} aria-hidden="true" /></button>
        <span className="project-share-icon">{messages ? <MessageSquare size={18} aria-hidden="true" /> : <Globe size={18} aria-hidden="true" />}</span>
        <div>
          <h2>{messages ? "Text message" : name}</h2>
          {address && <input ref={linkField} aria-label="Website link to share" value={address} readOnly onFocus={(event) => event.currentTarget.select()} />}
        </div>
      </header>
      <div className="project-device-share-content">
        {address ? <>
          {!messages && <ul aria-label="Share using">
            <li><a href={`mailto:?subject=${encodeURIComponent(name.replace(/\s+/g, " ").trim())}&body=${encodeURIComponent(address)}`}>
              <Mail size={17} aria-hidden="true" />Mail
            </a></li>
            <li><button type="button" onClick={() => copyFor("messages")}><MessageSquare size={17} aria-hidden="true" />Messages</button></li>
            <li><a href={pagesDocument(name, address)} download="website-link.rtf"><FileText size={17} aria-hidden="true" />Apple Pages<Download size={15} aria-hidden="true" /></a></li>
            <li><button type="button" onClick={() => copyFor("clipboard")}>
              {copyStatus === "copied" && !showMessages ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}Copy link
            </button></li>
          </ul>}
          {(messages || displayedCopyStatus) && <p role="status">
            {displayedCopyStatus === "manual" ? "Use your copy shortcut on the website link."
              : displayedCopyStatus === "copied" ? (showMessages ? "Link copied. Paste it in your message." : "Link copied.")
                : "Copy the link, then open Messages."}
          </p>}
          {messages && <button type="button" className="secondary" onClick={() => copyFor("messages")}>
            {displayedCopyStatus === "copied" ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            {displayedCopyStatus === "copied" ? "Copied" : "Copy link"}
          </button>}
          {showMessages && <a className="secondary" href="sms:">Open Messages<ArrowUpRight size={15} aria-hidden="true" /></a>}
        </> : <>
          <p>Add a public website address so the person you text can open the site.</p>
          <button type="button" className="secondary" onClick={() => close(onAddress)}>Add website address</button>
        </>}
      </div>
    </div>
  </dialog>;
}

export default function ProjectShareOptions({ address, shareLink, name, onAddress, onQr, onCopy }: Props) {
  const systemButton = useRef<HTMLButtonElement>(null);
  const [activeSheet, setActiveSheet] = useState<ShareSheet>();
  const [systemShareUnavailable, setSystemShareUnavailable] = useState(false);
  const nativeSharePending = useRef(false);
  const url = encodeURIComponent(address || "");
  const title = encodeURIComponent(name);
  const destinations = [
    { name: "LinkedIn", service: "linkedin", description: "Share with your professional network", href: url ? `https://www.linkedin.com/sharing/share-offsite/?url=${url}` : "https://www.linkedin.com/feed/" },
    { name: "Reddit", service: "reddit", description: "Start a link post in a community", href: `https://www.reddit.com/submit${url ? `?type=LINK&url=${url}&title=${title}` : ""}` },
    { name: "Telegram", service: "telegram", description: "Share with a chat or channel", href: url ? `https://t.me/share/url?url=${url}&text=${title}` : "https://web.telegram.org/" },
    { name: "Pinterest", service: "pinterest", description: "Choose an image to save to a board", href: url ? `https://www.pinterest.com/pin/create/button/?url=${url}&description=${title}` : "https://www.pinterest.com/pin-creation-tool/" },
  ];
  function isActive(trigger: HTMLButtonElement) {
    const focusedDialog = document.activeElement?.closest("dialog");
    return trigger.isConnected && !trigger.closest('[inert], [data-closing="true"]') && (!focusedDialog || focusedDialog.contains(trigger));
  }

  async function openTextMessage(event: MouseEvent<HTMLButtonElement>) {
    const trigger = event.currentTarget;
    const messageSheet: ShareSheet = { anchor: trigger, kind: "messages", address };
    setActiveSheet((current) => current ?? messageSheet);
    if (!address) return;
    const copyStatus = await onCopy(null) ? "copied" : "manual";
    setActiveSheet((current) => current === messageSheet ? { ...messageSheet, copyStatus } : current);
  }

  function openShareFallback(trigger: HTMLButtonElement) {
    if (!isActive(trigger)) return;
    if (address) setActiveSheet((current) => current ?? { anchor: trigger, kind: "system", address });
    else setSystemShareUnavailable(true);
  }

  async function openSystemShare() {
    const trigger = systemButton.current;
    if (!trigger || nativeSharePending.current) return;
    trigger.focus({ preventScroll: true });
    setSystemShareUnavailable(false);

    const data = { title: name, url: shareLink };
    try {
      // Request the native picker in the click handler to retain user activation.
      if (typeof navigator.share === "function" && navigator.canShare?.(data) !== false) {
        const request = navigator.share(data);
        if (request) {
          nativeSharePending.current = true;
          await request;
          return;
        }
      }
      openShareFallback(trigger);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      openShareFallback(trigger);
    } finally {
      nativeSharePending.current = false;
    }
  }

  return <><ul className="project-share-option-list" aria-label="Sharing destinations">
    {destinations.map((destination) => <li key={destination.service}>
      <a className="project-share-option" data-service={destination.service} data-tooltip={`Share on ${destination.name}`} href={destination.href} rel="noreferrer">
        <span className="project-share-target-icon" aria-hidden="true">
          <Image src={`/social/${destination.service}.svg`} width={21} height={21} alt="" />
        </span>
        <span><strong>{destination.name}</strong><small>{destination.description}</small></span>
        <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </li>)}
    <li>
      <button type="button" className="project-share-option" data-service="messages" aria-haspopup="dialog"
        aria-expanded={activeSheet?.kind === "messages"} aria-controls={activeSheet?.kind === "messages" ? "project-text-message-sheet" : undefined} onClick={openTextMessage}>
        <span className="project-share-target-icon"><MessageSquare size={21} aria-hidden="true" /></span>
        <span><strong>Text message</strong><small>Copy the link and open Messages</small></span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    </li>
    <li>
      <button type="button" className="project-share-option" data-service="qr" aria-haspopup="dialog" onClick={(event) => onQr(event.currentTarget)}>
        <span className="project-share-target-icon"><QrCode size={21} aria-hidden="true" /></span>
        <span><strong>QR code</strong><small>Show a scannable website link</small></span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    </li>
    <li>
      <button ref={systemButton} type="button" className="project-share-option" data-service="system"
        aria-haspopup="dialog" aria-expanded={activeSheet?.kind === "system"} aria-controls={activeSheet?.kind === "system" ? "project-system-share-sheet" : undefined}
        onClick={openSystemShare}>
        <span className="project-share-target-icon"><Share2 size={21} aria-hidden="true" /></span>
        <span><strong>System share sheet</strong><small role="status">{systemShareUnavailable ? "Device sharing is unavailable here." : "Open your device’s share menu"}</small></span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>
    </li>
    {address && <li>
      <a className="project-share-option" data-service="pages" href={pagesDocument(name, address)} download="website-link.rtf">
        <span className="project-share-target-icon"><FileText size={21} aria-hidden="true" /></span>
        <span><strong>Apple Pages</strong><small>Download a document with the website link</small></span>
        <Download size={15} aria-hidden="true" />
      </a>
    </li>}
  </ul>{activeSheet && <DeviceShareSheet activeSheet={activeSheet} name={name} onAddress={onAddress} onCopy={onCopy} onClose={() => {
    setActiveSheet(undefined);
    activeSheet.anchor.focus({ preventScroll: true });
  }} />}</>;
}
