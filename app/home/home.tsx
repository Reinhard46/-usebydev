"use client";

import { useLayoutEffect, useState } from "react";
import Image from "next/image";
import {
  Apple, ArrowRight, Check, ChevronDown, CodeXml, GitBranch, LockKeyhole, MessageCircle, Mic,
  Monitor, PanelsTopLeft, Plus, Rocket, Smartphone, Sparkles,
} from "lucide-react";
import { briefLimit } from "../build/brief-text";
import { notifyAccountTabs } from "../auth/account-events";
import { legalDocumentHref } from "../settings/legal-data";
import { readHomeDraft, saveHomeDraft } from "./draft";
import { Cover, Featured, Showcase, type Begin } from "./showcase";
import SignIn from "./sign-in";
import styles from "./home.module.css";

function Brand() {
  return <a className={styles.brand} href="#top" aria-label="UseByDev home">
    <Image src="/favicon.svg" width={68} height={68} alt="" loading="eager" unoptimized />
    <span>UseBy<span>Dev</span></span>
  </a>;
}

function Navigation() {
  return <nav aria-label="Explore">
    <a href="#projects">Projects</a>
    <a href="#templates">Templates</a>
    <a href="#how-it-works">How it works</a>
    <a href="#faq">FAQ</a>
  </nav>;
}

function Waves() {
  return <svg className={styles.waves} aria-hidden="true" viewBox="0 0 1440 400" preserveAspectRatio="none" fill="none">
    <defs>
      <linearGradient id="wave-fade">
        <stop stopColor="#6dceff" stopOpacity=".6" />
        <stop offset=".38" stopColor="#baf6ff" />
        <stop offset=".78" stopColor="#71d7ff" stopOpacity=".5" />
        <stop offset="1" stopColor="#77ceff" stopOpacity="0" />
      </linearGradient>
      <filter id="wave-glow" x="-20%" width="140%" y="-40%" height="180%">
        <feGaussianBlur stdDeviation="8" />
      </filter>
    </defs>
    {[false, true].map(right =>
      <g key={String(right)} transform={right ? "translate(1440 0) scale(-1 .86)" : undefined}>
        {Array.from({ length: 42 }, (_, i) => {
          const t = i / 41;
          const twist = Math.sin(t * Math.PI * 2);
          const y1 = 191 + 42 * t - 122 * twist;
          const y2 = (right ? 92 : 133) + 47 * t + 115 * twist;
          const d = `M-16 ${Math.round(t * 400)} C 132 ${Math.round(y1)}, 160 ${Math.round(y2)}, 379 ${right ? 243 - 4 * i : 214 - 2 * i}`;
          return <g key={i} stroke="url(#wave-fade)">
            {(i === 0 || i === 41) && <path d={d} strokeWidth="13" filter="url(#wave-glow)" />}
            <path d={d} strokeWidth={i === 0 || i === 41 ? 1.65 : .65} />
          </g>;
        })}
      </g>)}
  </svg>;
}

function Android() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M5 9a7 6 0 0 1 14 0H5v8q0 2 2 2h10q2 0 2-2V9M2 10v6m20-6v6M8 4 6 1m10 3 2-3M9 19v3m6-3v3M9 6h.1M15 6h.1"/>
  </svg>;
}

const platforms = [
  ["web", "Website", Monitor], ["native", "Native app", Smartphone], ["ios", "iOS", Apple], ["android", "Android", Android],
] as const;

function Hero({ prompt, update, begin }: { prompt: string; update: (text: string) => void; begin: Begin }) {
  const [signedOut, setSignedOut] = useState(false);
  useLayoutEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("signedOut") !== "1") return;
    notifyAccountTabs("identity");
    setSignedOut(true);
    url.searchParams.delete("signedOut");
    window.history.replaceState(null, "", url);
  }, []);

  return <section className={styles.hero} aria-labelledby="home-title">
    <Waves />
    <h1 id="home-title">What will you <em>build?</em></h1>
    <p role="status">{signedOut ? "You’re signed out." : "Start with your idea or explore a project below."}</p>
    <form className={styles.composer} onSubmit={event => { event.preventDefault(); begin("Continue building in your workspace."); }}>
      <textarea placeholder="Describe your website or app..." aria-label="Describe your website or app" rows={2}
        maxLength={briefLimit} value={prompt} onChange={event => update(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }} />
      <div className={styles.actions}>
        <button type="button" aria-label="Add files or images" aria-haspopup="dialog" onClick={() => begin("Add files and reference images in your workspace.")}><Plus /></button>
        <button type="button" aria-haspopup="dialog" onClick={() => begin("Use Smart to review and refine your idea.")}><Sparkles /> Smart <ChevronDown /></button>
        <button type="button" aria-label="Dictate your idea" aria-haspopup="dialog" onClick={() => begin("Use the microphone in your workspace to describe your project.")}><Mic /></button>
        <button type="submit" className={styles.primary} aria-haspopup="dialog">Build <ArrowRight /></button>
      </div>
    </form>
    <div className={styles.platforms}>
      {platforms.map(([target, label, Icon]) =>
        <button type="button" key={target} aria-haspopup="dialog" onClick={() => begin(`Continue with ${label} selected in your workspace.`, { target })}>
          <Icon />{label}
        </button>)}
    </div>
  </section>;
}

const steps = [
  [MessageCircle, "Describe your idea", "Tell the AI who it’s for, what it should do and how it should feel. Add a reference image or start from a template."],
  [PanelsTopLeft, "Preview and refine", "Review the first web preview on desktop and mobile. Ask for changes in chat or edit the files yourself."],
  [Rocket, "Publish when ready", "Share a link to a published web preview. Keep working on your draft until you’re ready to publish another version."],
] as const;

const features = [
  [CodeXml, "Code editor", "Open the project files and make a precise change to the layout or styling."],
  [GitBranch, "Integrations", "Connect a GitHub repository to bring your project into your development workflow."],
  [LockKeyhole, "Account security", "Enable two-factor authentication and review signed-in devices in Account & Security."],
] as const;

const questions = [
  ["Can I explore before signing up?", "Yes. Browse the showcase, search templates and write a brief here. Sign in or create an account when you want to use a starter or build."],
  ["How do I use a project or template?", "Select a project or starter template, then sign in. Its brief opens in your workspace alongside any instructions you typed. Edit the brief before you build."],
  ["Can I build an iOS or Android app?", "Choose a platform to guide the project. You’ll start with a web preview. A native build, device testing and an app store release each need separate setup."],
  ["Who can see my drafts?", "Your workspace requires a verified account. The public examples here are separate from private projects. Anyone with a published preview link can see that version."],
  ["How do I share a website?", "Open the project, choose Publish, then Publish preview. Copy the link and share it with anyone who needs to review the site."],
];

function Details({ begin }: { begin: Begin }) {
  return <>
    <section className={styles.section} id="how-it-works">
      <h2>How it works</h2>
      <div className={styles.points}>
        {steps.map(([Icon, heading, body]) =>
          <article key={heading}><Icon /><h3>{heading}</h3><p>{body}</p></article>)}
      </div>
      <div className={styles.example} id="features">
        <div>
          <span className={styles.eyebrow}><Sparkles size={18} /> Inside the builder</span>
          <h2>From a brief to a web preview</h2>
          <p>“Design a home goods store with a mint speaker, warm peach tones and a bold serif headline.”</p>
          <ul>
            {["Plan the storefront layout", "Design the hero and product collections", "Check the mobile preview"].map(step =>
              <li key={step}><Check size={18} />{step}</li>)}
          </ul>
        </div>
        <Cover id="goodform" />
      </div>
      <div className={styles.points}>
        {features.map(([Icon, heading, body]) =>
          <article key={heading}><Icon /><h3>{heading}</h3><p>{body}</p></article>)}
      </div>
    </section>
    <section className={styles.section} id="faq">
      <h2>Frequently asked questions</h2>
      <div className={styles.questions}>
        {questions.map(([title, description]) =>
          <details key={title}>
            <summary>{title}<Plus size={20} /></summary>
            <p>{description}</p>
          </details>)}
      </div>
    </section>
    <section className={styles.cta}>
      <h2>Ready to build?</h2>
      <button className={styles.primary} type="button" aria-haspopup="dialog" onClick={() => begin("Start a project in your workspace.")}>
        Start building <ArrowRight size={20} />
      </button>
    </section>
  </>;
}

export default function Home() {
  const [prompt, setPrompt] = useState("");
  const [reason, setReason] = useState("");
  useLayoutEffect(() => {
    const saved = readHomeDraft();
    if (saved) setPrompt(saved.prompt);
  }, []);

  function update(text: string) {
    setPrompt(text);
    saveHomeDraft({ prompt: text });
  }

  const begin: Begin = (message, choice) => {
    const saved = saveHomeDraft({ prompt, ...choice });
    setReason(saved ? message : "Tab storage is unavailable. Copy your brief before signing in.");
  };

  return <div id="top" className={styles.home}>
    <header className={styles.header}>
      <Brand />
      <Navigation />
      <button type="button" aria-haspopup="dialog" onClick={() => begin("Open your UseByDev workspace.")}>Sign in</button>
    </header>
    <main>
      <Hero prompt={prompt} update={update} begin={begin} />
      <Featured begin={begin} />
      <Showcase begin={begin} />
      <Details begin={begin} />
    </main>
    <footer className={styles.footer}>
      <Brand />
      <Navigation />
      <div>
        <a href={legalDocumentHref("terms")}>Terms</a>
        <a href={legalDocumentHref("privacy")}>Privacy</a>
      </div>
    </footer>
    {reason && <SignIn reason={reason} close={() => { saveHomeDraft({ prompt }); setReason(""); }} />}
  </div>;
}
