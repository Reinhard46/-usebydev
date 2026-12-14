"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight, ArrowUpRight, Braces, Bug, Check, ChevronDown, ChevronRight, Cookie,
  Copy, CreditCard, FileText, Globe2, Headphones, Lightbulb, ShieldCheck, Zap,
} from "lucide-react";
import { legalDocumentHref, legalDocumentTitles } from "./legal-data";
import { settingsPageLabels, type SettingsPage } from "./settings-pages";
import { AboutArt } from "./about-art";
import "./about-settings.css";

const version = process.env.NEXT_PUBLIC_APP_VERSION;
const build = process.env.NEXT_PUBLIC_APP_BUILD;
const channel = process.env.NEXT_PUBLIC_APP_CHANNEL;
const builtAt = new Date(process.env.NEXT_PUBLIC_APP_BUILT_AT!);
const buildDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
}).format(builtAt);

const news = [
  { page: "plans", icon: Zap, text: "Compare Free with plans under consideration." },
  { page: "billing", icon: CreditCard, text: "Check project usage and billing alerts." },
  { page: "region", icon: Globe2, text: "Search languages and view time zone offsets." },
] as const;

const tips = [
  { title: "Report a problem", icon: Bug, text: "Tell us which page you were on, what you clicked and what happened. You can copy your build details from System information." },
  { title: "Suggest a feature", icon: Lightbulb, text: "Tell us what you want to do and how it would help you with a project." },
] as const;

const documents = [
  { id: "terms", icon: FileText }, { id: "privacy", icon: ShieldCheck },
  { id: "cookies", icon: Cookie }, { id: "licenses", icon: Braces },
] as const;

function PlatformInformation() {
  const [copy, setCopy] = useState<"ready" | "done" | "manual">("ready");
  const info = [`Usebydev ${version} (${build})`, `Release channel: ${channel}`, `Build date: ${buildDate}`].join("\n");
  async function copyInfo() {
    try {
      await navigator.clipboard.writeText(info);
      setCopy("done");
    } catch {
      setCopy("manual");
    }
  }

  return <section className="ub-about-card ub-about-platform">
    <h2>Platform information</h2>
    <dl>
      <div><dt>Version</dt><dd>{version}</dd></div>
      <div><dt>Last updated</dt><dd><time dateTime={builtAt.toISOString()}>{buildDate}</time></dd></div>
      <div><dt>Release channel</dt><dd><span className="ub-about-channel">{channel}</span></dd></div>
      <div><dt>Website</dt><dd><a href="https://usebydev.com">usebydev.com <ArrowUpRight size={14} /></a></dd></div>
    </dl>
    <details className="ub-about-system">
      <summary>System information <ChevronDown size={15} /></summary>
      <div className="ub-about-build">
        <span>Build <code>{build}</code></span>
        <button type="button" className="ub-about-copy" onClick={copyInfo} onBlur={() => setCopy(state => state === "done" ? "ready" : state)}>
          {copy === "done" ? <Check size={15} /> : <Copy size={15} />}
          <span aria-live="polite">{copy === "done" ? "System info copied" : "Copy system info"}</span>
        </button>
      </div>
      {copy === "manual" && <label>Copy these details manually
        <textarea readOnly rows={3} value={info} onFocus={event => event.target.select()} />
      </label>}
    </details>
  </section>;
}

export default function AboutSettings({ onOpenSection }: { onOpenSection: (page: SettingsPage) => void }) {
  return <main className="appearance-page settings-detail-page about-page" aria-labelledby="workspace-detail-title">
    <header className="ub-about-hero">
      <AboutArt />
      <div className="ub-about-intro">
        <h1 id="workspace-detail-title">About Usebydev</h1>
        <p>Usebydev brings your project brief, code and live preview together in one workspace for building websites and apps.</p>
      </div>
    </header>

    <div className="ub-about-grid">
      <PlatformInformation />
      <section className="ub-about-card ub-about-news">
        <div className="ub-about-head">
          <h2>What’s new</h2>
          <time dateTime="2026-12-14">14 Dec 2026</time>
        </div>
        {news.map(({ page, icon: Icon, text }) =>
          <button type="button" key={page} className="ub-about-row" onClick={() => onOpenSection(page)}>
            <span className="ub-about-icon" data-feature={page}><Icon size={17} /></span>
            <span><strong>{settingsPageLabels[page]}</strong><small>{text}</small></span>
            <ChevronRight size={16} />
          </button>
        )}
        <details className="ub-about-history">
          <summary>Release history <ChevronDown size={15} /></summary>
          <p>Earlier on 14 December 2026</p>
          <ul>
            <li>Manage GitHub repository links for each project in Source Control.</li>
            <li>Choose a platform preset in Build Defaults.</li>
            <li>Turn individual project skills on or off in Skills.</li>
          </ul>
        </details>
      </section>
      <section className="ub-about-card ub-about-links">
        <h2>Help &amp; feedback</h2>
        <button type="button" className="ub-about-row" onClick={() => onOpenSection("support")}>
          <Headphones size={17} /> Contact support <ChevronRight size={16} />
        </button>
        {tips.map(({ title, icon: Icon, text }) =>
          <details key={title}>
            <summary className="ub-about-row"><Icon size={17} />{title}<ChevronDown size={16} /></summary>
            <div className="ub-about-tip">
              <p>{text}</p>
              <button type="button" onClick={() => onOpenSection("support")}>Open Support <ArrowRight size={14} /></button>
            </div>
          </details>
        )}
      </section>
      <section className="ub-about-card ub-about-links">
        <h2>Legal &amp; privacy</h2>
        {documents.map(({ id, icon: Icon }) =>
          <Link className="ub-about-row" key={id} href={legalDocumentHref(id)} prefetch={false}>
            <Icon size={17} /> {legalDocumentTitles[id]} <ChevronRight size={16} />
          </Link>
        )}
      </section>
    </div>
    <footer>© {builtAt.getUTCFullYear()} Usebydev</footer>
  </main>;
}
