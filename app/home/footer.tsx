import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, ChevronDown, History, Layers, Monitor, PencilLine, X } from "lucide-react";
import Image from "next/image";
import CookiePreferences from "../settings/cookie-preferences";
import { ContactForm } from "../settings/legal-contact";
import { legalDocumentHref } from "../settings/legal-data";
import styles from "./home.module.css";
import { restorePublicView } from "./public-view";

const titles = { pricing: "Pricing", support: "Contact support", cookies: "Cookie preferences" };
export type Panel = keyof typeof titles;

export function Brand({ href = "#top" }: { href?: string }) {
  return <a className={styles.brand} href={href} aria-label="UseByDev home">
    <Image src="/favicon.svg" width={68} height={68} alt="" loading="eager" unoptimized />
    <span>UseBy<span>Dev</span></span>
  </a>;
}

export function HomePanel({ panel, close, describe }: { panel: Panel; close: () => void; describe?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog className={`${styles.panel} ${styles.infoPanel}`} data-panel={panel} ref={dialog} aria-labelledby="home-panel-title"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}
    onClick={event => {
      if (busy || event.target !== event.currentTarget) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
    }}>
    <header>
      <h2 id="home-panel-title">{titles[panel]}</h2>
      <button type="button" disabled={busy} aria-label="Close dialog" onClick={close}><X size={21} /></button>
    </header>
    {panel === "support" && <ContactForm onBusy={setBusy} />}
    {panel === "pricing" && <div className={styles.plan}>
      <div>
        <h3>Free</h3>
        <p>No credits or payment required. Sign in to start building.</p>
        {describe
          ? <button className={styles.primary} onClick={() => { dialog.current?.close(); close(); describe(); }}>Describe your idea <ArrowUp /></button>
          : <a className={styles.primary} href="/#idea">Describe your idea <ArrowUp /></a>}
      </div>
      <div>
        <h3>What’s included</h3>
        <ul>
          <li><PencilLine />Project drafts</li>
          <li><Layers />Build plans</li>
          <li><Monitor />Web previews</li>
          <li><History />Project backups</li>
        </ul>
      </div>
    </div>}
    {panel === "cookies" && <>
      <p>UseByDev currently uses no analytics or marketing trackers. <a href={legalDocumentHref("cookies")}>Cookie Policy</a></p>
      <CookiePreferences standalone />
    </>}
  </dialog>;
}

function FooterGroup({ heading, children }: { heading: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    setExpanded(toggle.current?.getAttribute("aria-expanded") === "true");
  }, []);
  const id = "footer-" + heading.toLowerCase();
  return <section className={styles.group}>
    <h3>{heading}</h3>
    <button type="button" ref={toggle} suppressHydrationWarning aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
      {heading}<ChevronDown size={18} aria-hidden="true" />
    </button>
    <div id={id}>{children}</div>
  </section>;
}

export function Footer({ home = false, show }: { home?: boolean; show: (panel: Panel) => void }) {
  const base = home ? "" : "/";
  function action(panel: Panel) {
    return <button type="button" aria-haspopup="dialog" onClick={() => show(panel)}>{titles[panel]}</button>;
  }

  return <footer className={styles.footer}>
    <div className={styles.footerBrand}>
      <Brand href={home ? "#top" : "/"} />
      <p>Create websites and apps with AI.</p>
    </div>
    <nav aria-label="Footer">
      <FooterGroup heading="Product">
        <a href={base + "#projects"}>Explore projects</a>
        <a href={base + "#templates"}>Templates</a>
        {action("pricing")}
      </FooterGroup>
      <FooterGroup heading="Resources">
        <a href={base + "#how-it-works"}>How it works</a>
        <a href={base + "#faq"}>FAQ</a>
        {action("support")}
        <a href="/help">Help Centre</a>
      </FooterGroup>
      <div>
        <FooterGroup heading="Company"><a href="/about">About UseByDev</a></FooterGroup>
        <div className={styles.legal}>
          <a href={legalDocumentHref("terms")}>Terms of Service</a>
          <a href={legalDocumentHref("privacy")}>Privacy Policy</a>
        </div>
      </div>
    </nav>
    <div className={styles.copyright}>
      <span>© {new Date().getUTCFullYear()} UseByDev</span>
      {action("cookies")}
      <a href="#top">Back to top <ArrowUp size={16} aria-hidden="true" /></a>
    </div>
    <script dangerouslySetInnerHTML={{ __html: restorePublicView }} />
  </footer>;
}
