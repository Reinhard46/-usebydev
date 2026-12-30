"use client";

import Link from "next/link";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight, ArrowUpRight, Braces, Bug, Check, ChevronDown, ChevronRight, Cookie,
  Copy, CreditCard, FileText, Globe2, Headphones, Lightbulb, ShieldCheck, Zap,
} from "lucide-react";
import { useLegalReader } from "../legal/use-legal-reader";
import { legalDocumentHref, legalDocumentTitles } from "./legal-data";
import { settingsPageLabels, type SettingsPage } from "./settings-pages";
import { AboutArt } from "./about-art";
import { releaseNotes, type SupportTopic } from "./about-data";
import { useAboutView, type Disclosure } from "./use-about-view";
import "./about-settings.css";

const version = process.env.NEXT_PUBLIC_APP_VERSION;
const build = process.env.NEXT_PUBLIC_APP_BUILD;
const channel = process.env.NEXT_PUBLIC_APP_CHANNEL;
const builtAt = new Date(process.env.NEXT_PUBLIC_APP_BUILT_AT!);
const buildDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
}).format(builtAt);

const { latest, history } = releaseNotes();
const featureIcons = { plans: Zap, billing: CreditCard, region: Globe2, "source-control": Braces, stacks: Braces, skills: Zap };
const releaseDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const tips = [
  { topic: "problem", title: "Report a problem", icon: Bug, text: "Tell us which page you were on, what you clicked and what happened. You can copy your build details from System information." },
  { topic: "feature", title: "Suggest a feature", icon: Lightbulb, text: "Tell us what you want to do and how it would help you with a project." },
] as const;

const documents = [
  { id: "terms", icon: FileText }, { id: "privacy", icon: ShieldCheck },
  { id: "cookies", icon: Cookie }, { id: "licenses", icon: Braces },
] as const;

function AboutDisclosure({ name, open, setOpen, title, children, className, row = false }: Disclosure & {
  title: ReactNode;
  children: ReactNode;
  className?: string;
  row?: boolean;
}) {
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);

  return <div className={className} onKeyDown={event => {
    if (event.key !== "Escape" || !open) return;
    event.stopPropagation();
    setOpen(false);
    toggle.current?.focus({ preventScroll: true });
  }}>
    <button ref={toggle} data-about-control={name} type="button" className={row ? "ub-about-row" : "ub-about-toggle"}
      aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
      {title}<ChevronDown size={row ? 16 : 15} aria-hidden="true" />
    </button>
    <div className="ub-about-reveal" id={id} inert={!open}>
      <div>{children}</div>
    </div>
  </div>;
}

const copyLabel = { ready: "Copy system info", pending: "Copying…", done: "Copied", manual: "Try again" };
const copyStatus = {
  ready: "Only these details will be copied.",
  pending: "Copying system info…",
  done: "System info copied.",
  manual: "Copy failed. Copy the text manually.",
};

function PlatformInformation({ system }: { system: Disclosure }) {
  const [copy, setCopy] = useState<keyof typeof copyLabel>("ready");
  const attempt = useRef(0);
  const button = useRef<HTMLButtonElement>(null);
  const manual = useRef<HTMLTextAreaElement>(null);
  const status = useId();
  const info = [`UseByDev ${version} (${build})`, `Release channel: ${channel}`, `Build date: ${buildDate}`].join("\n");

  useLayoutEffect(() => () => { attempt.current++; }, []);
  useLayoutEffect(() => {
    if (copy !== "manual" || !manual.current || document.activeElement !== button.current) return;
    const field = manual.current;
    field.focus({ preventScroll: true });
    field.select();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      document.documentElement.dataset.motion === "Reduced";
    field.scrollIntoView({ block: "nearest", behavior: reduced ? "instant" : "smooth" });
  }, [copy]);

  async function copyInfo() {
    if (copy === "pending") return;
    button.current?.focus({ preventScroll: true });
    const current = ++attempt.current;
    setCopy("pending");
    try {
      await navigator.clipboard.writeText(info);
      if (attempt.current === current) setCopy("done");
    } catch {
      if (attempt.current === current) setCopy("manual");
    }
  }

  return <section className="ub-about-card ub-about-platform">
    <h2>Platform information</h2>
    <dl>
      <div><dt>Version</dt><dd>{version}</dd></div>
      <div><dt>Build date</dt><dd><time dateTime={builtAt.toISOString()}>{buildDate}</time></dd></div>
      <div><dt>Release channel</dt><dd><span className="ub-about-channel">{channel}</span></dd></div>
      <div><dt>Website</dt><dd><Link data-about-control="website" href="https://usebydev.com" prefetch={false}>usebydev.com <ArrowUpRight size={14} /></Link></dd></div>
    </dl>
    <AboutDisclosure {...system} className="ub-about-system" title="System information" setOpen={open => {
      attempt.current++;
      setCopy("ready");
      system.setOpen(open);
    }}>
      <div className="ub-about-build">
        <div className="ub-about-info">
          <pre aria-hidden={copy === "manual"}>{info}</pre>
          {copy === "manual" && <textarea ref={manual} data-about-control="manual" aria-label="System information to copy manually"
            aria-describedby={status} readOnly value={info} rows={3} onFocus={event => event.target.select()} />}
        </div>
        <button ref={button} type="button" className="ub-about-copy" data-about-control="copy"
          aria-disabled={copy === "pending"} aria-describedby={status} onClick={copyInfo}
          onBlur={() => setCopy(state => state === "done" ? "ready" : state)}>
          {copy === "done" ? <Check size={15} /> : <Copy size={15} />}
          <span data-reserve={copyLabel.ready}><span>{copyLabel[copy]}</span></span>
        </button>
      </div>
      <p className="ub-about-copy-status" role="status" id={status} data-reserve={copyStatus.manual}>
        <span>{copyStatus[copy]}</span>
      </p>
    </AboutDisclosure>
  </section>;
}

export default function AboutSettings({ onOpenSection }: {
  onOpenSection: (page: SettingsPage, followLink: boolean, topic?: SupportTopic) => void;
}) {
  const { onRead, reader } = useLegalReader("workspace");
  const { main, disclosure, rememberLink } = useAboutView();

  function destination(page: SettingsPage, topic?: SupportTopic) {
    const control = topic ? `support-${topic}` : page;
    return {
      "data-about-control": control,
      onClick() {
        rememberLink(control);
        onOpenSection(page, true, topic);
      },
    };
  }

  return <main ref={main} className="appearance-page settings-detail-page about-page" aria-labelledby="workspace-detail-title">
    <header className="ub-about-hero">
      <AboutArt />
      <div className="ub-about-intro">
        <h1 id="workspace-detail-title">About UseByDev</h1>
        <p>UseByDev brings your project brief, code and live preview together in one workspace for building websites and apps.</p>
      </div>
    </header>

    <div className="ub-about-grid">
      <PlatformInformation system={disclosure("system")} />
      <section className="ub-about-card ub-about-news">
        <div className="ub-about-head">
          <h2>What’s new</h2>
          <time dateTime={latest.date}>{releaseDate.format(new Date(latest.date))}</time>
        </div>
        {latest.changes.map(({ page, text }) => {
          const Icon = featureIcons[page];
          return <button type="button" key={page} className="ub-about-row" {...destination(page)}>
            <span className="ub-about-icon" data-feature={page}><Icon size={17} /></span>
            <span><strong>{settingsPageLabels[page]}</strong><small>{text}</small></span>
            <ChevronRight size={16} />
          </button>;
        })}
        <AboutDisclosure {...disclosure("history")} className="ub-about-history" title="Release history">
          {history.map(release => <div key={release.date}>
            <p><time dateTime={release.date}>{releaseDate.format(new Date(release.date))}</time></p>
            <ul>{release.changes.map(({ page, text }) =>
              <li key={page}><strong>{settingsPageLabels[page]}</strong> · {text}</li>
            )}</ul>
          </div>)}
        </AboutDisclosure>
      </section>
      <section className="ub-about-card ub-about-links ub-about-help">
        <h2>Help &amp; feedback</h2>
        <button type="button" className="ub-about-row" {...destination("support")}>
          <Headphones size={17} /> Contact support <ChevronRight size={16} />
        </button>
        {tips.map(({ topic, title, icon: Icon, text }) =>
          <AboutDisclosure {...disclosure(topic)} key={topic} row title={<><Icon size={17} aria-hidden="true" />{title}</>}>
            <div className="ub-about-tip">
              <p>{text}</p>
              <button type="button" {...destination("support", topic)}>Open Support <ArrowRight size={14} /></button>
            </div>
          </AboutDisclosure>
        )}
      </section>
      <section className="ub-about-card ub-about-links">
        <h2>Legal &amp; privacy</h2>
        {reader}
        {documents.map(({ id, icon: Icon }) =>
          <a className="ub-about-row" key={id} data-about-control={id} href={legalDocumentHref(id)} aria-haspopup="dialog" onClick={onRead}>
            <Icon size={17} /> {legalDocumentTitles[id]} <ChevronRight size={16} />
          </a>
        )}
      </section>
    </div>
    <footer>© {builtAt.getUTCFullYear()} UseByDev</footer>
  </main>;
}
