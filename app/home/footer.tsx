import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUp, ChevronDown, X } from "lucide-react";
import { ContactForm } from "../settings/legal-contact";
import { legalDocumentHref } from "../settings/legal-data";
import { freeFeatures } from "../settings/plan-options";
import styles from "./home.module.css";

const titles = { about: "About UseByDev", pricing: "Pricing", support: "Contact support" };
export type Panel = keyof typeof titles;

export function HomePanel({ panel, close }: { panel: Panel; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog className={styles.panel} ref={dialog} aria-labelledby="home-panel-title"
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
    {panel === "pricing" && <>
      <h3>Free plan</h3>
      <p>{freeFeatures} are included. No credits or payment are required.</p>
      <p>Free is the only plan currently available.</p>
    </>}
    {panel === "about" && <>
      <p>UseByDev helps you turn a description into a website or app preview. Explore projects, choose a template or write your own brief before signing in.</p>
      <p>In your workspace, refine the result and share a link when you’re ready.</p>
      <a href="#how-it-works" onClick={close}>How it works</a>
    </>}
  </dialog>;
}

function FooterGroup({ heading, children }: { heading: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const id = "footer-" + heading.toLowerCase();
  return <section className={styles.group}>
    <h3>{heading}</h3>
    <button type="button" aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(!expanded)}>
      {heading}<ChevronDown size={18} aria-hidden="true" />
    </button>
    <div id={id}>{children}</div>
  </section>;
}

export function Footer({ brand, show }: { brand: ReactNode; show: (panel: Panel) => void }) {
  function action(panel: Panel) {
    return <button type="button" aria-haspopup="dialog" onClick={() => show(panel)}>{titles[panel]}</button>;
  }

  return <footer className={styles.footer}>
    <div className={styles.footerBrand}>
      {brand}
      <p>Create websites and apps with AI.</p>
    </div>
    <nav aria-label="Footer">
      <FooterGroup heading="Product">
        <a href="#projects">Projects</a>
        <a href="#templates">Templates</a>
        {action("pricing")}
      </FooterGroup>
      <FooterGroup heading="Resources">
        <a href="#how-it-works">How it works</a>
        <a href="#faq">FAQ</a>
        {action("support")}
      </FooterGroup>
      <div>
        <FooterGroup heading="Company">{action("about")}</FooterGroup>
        <div className={styles.legal}>
          <a href={legalDocumentHref("terms")}>Terms of Service</a>
          <a href={legalDocumentHref("privacy")}>Privacy Policy</a>
        </div>
      </div>
    </nav>
    <div className={styles.copyright}>
      <span>© {new Date().getUTCFullYear()} UseByDev</span>
      <a href="#top">Back to top <ArrowUp size={16} aria-hidden="true" /></a>
    </div>
  </footer>;
}
