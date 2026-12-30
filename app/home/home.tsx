"use client";

import { useLayoutEffect, useRef, useState, type Ref } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { AccountAvailability } from "../auth/availability";
import {
  Apple, ArrowRight, ArrowUp, ArrowUpRight, ChevronDown, Check, Mic,
  Monitor, Plus, Smartphone, Sparkles,
} from "lucide-react";
import { briefLimit } from "../build/brief-text";
import { notifyAccountTabs } from "../auth/account-events";
import { Brand, Footer, HomePanel, type Panel } from "./footer";
import { readHomeDraft, saveHomeDraft } from "./draft";
import { Featured, Templates, type Begin } from "./showcase";
import SignIn from "./sign-in";
import styles from "./home.module.css";
import { publicFont } from "./public-font";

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

function Hero({ prompt, update, begin, input }: {
  prompt: string;
  update: (text: string) => void;
  begin: Begin;
  input: Ref<HTMLTextAreaElement>;
}) {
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
    <form id="idea" className={styles.composer} onSubmit={event => { event.preventDefault(); begin("Continue building in your workspace."); }}>
      <textarea ref={input} placeholder="Describe your website or app..." aria-label="Describe your website or app" rows={2}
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
  ["Describe your idea", "Write a brief or choose a template. Sign in to start building."],
  ["Preview and refine", "Check your shop on desktop and mobile. Adjust the layout, colours and text."],
  ["Share your preview", "Publish when you’re ready. Anyone with the link can view your web preview."],
] as const;

const questions = [
  ["Can I explore without an account?", "Yes. Browse projects and templates, then describe your idea. Sign in when you’re ready to build."],
  ["How much does it cost?", "UseByDev currently offers a Free plan. You can create drafts, build plans, previews and backups without buying credits.", "pricing"],
  ["Can I build a website or a mobile app?", "Yes. Choose Website, Native app, iOS or Android to guide the brief. You’ll start with a web preview. A native build, device testing and an app store release each need separate setup."],
  ["Who can see my drafts?", "Projects are saved in your browser. Publishing shares a web preview with anyone who has the link. Export a backup before clearing your browser data.", "privacy"],
  ["Can I use my own designs and images?", "Yes. Use material you own or have permission to publish. Review generated content and any third-party licences before sharing your project.", "terms"],
  ["Can I make changes after publishing?", "Yes. Keep editing your draft and publish a new preview when you’re ready to share the changes."],
];

function Details({ show, describe }: { show: (panel: Panel) => void; describe: () => void }) {
  return <>
    <section className={styles.section} id="how-it-works">
      <h2>How it works</h2>
      <div className={styles.points}>
        {steps.map(([heading, body], index) =>
          <article key={heading}>
            <div className={styles.stepArt} aria-hidden="true">
              {index === 0 && <span>Build a shop for my handmade ceramics.<ArrowUp /></span>}
              {index === 1 && <Image alt="" src="/showcase/forma.webp" width={260} height={161} unoptimized />}
              {index === 2 && <><Check />Preview published</>}
            </div>
            <h3><span>{index + 1}</span>{heading}</h3><p>{body}</p>
          </article>)}
      </div>
      <a href="#templates" className={styles.textLink}>Browse templates <ArrowRight size={18} /></a>
    </section>
    <section className={styles.faq} id="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">Frequently asked questions</h2>
      <div className={styles.questions}>
        {questions.map(([title, description, more]) =>
          <details key={title} suppressHydrationWarning>
            <summary>{title}</summary>
            <p>{description}
              {more === "pricing" && <> <button type="button" aria-haspopup="dialog" onClick={() => show("pricing")}>See pricing</button></>}
              {more === "privacy" && <> <a href="/legal/privacy-policy">Privacy Policy</a></>}
              {more === "terms" && <> <a href="/legal/terms-of-service">Terms of Service</a></>}
            </p>
          </details>)}
      </div>
      <div className={styles.contact}>
        <p>Can’t find an answer?</p>
        <button type="button" aria-haspopup="dialog" onClick={() => show("support")}>Contact support <ArrowUpRight aria-hidden="true" /></button>
      </div>
    </section>
    <section className={styles.cta} aria-labelledby="ready-title">
      <h2 id="ready-title">Ready to <em>build?</em></h2>
      <button className={styles.primary} type="button" onClick={describe}>
        Describe your idea <ArrowUp aria-hidden="true" />
      </button>
    </section>
  </>;
}

export default function Home({ recovery }: { recovery?: AccountAvailability }) {
  const router = useRouter();
  const input = useRef<HTMLTextAreaElement>(null);
  const [panel, setPanel] = useState<Panel>();
  const [prompt, setPrompt] = useState("");
  const [reason, setReason] = useState("");
  useLayoutEffect(() => {
    const saved = readHomeDraft();
    if (saved) setPrompt(saved.prompt);
  }, []);

  function describe() {
    const field = input.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    const reduced = document.documentElement.dataset.motion === "Reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    field.scrollIntoView({ block: "center", behavior: reduced ? "instant" : "smooth" });
  }

  function update(text: string) {
    setPrompt(text);
    saveHomeDraft({ prompt: text });
  }

  const begin: Begin = (message, choice) => {
    const saved = saveHomeDraft({ prompt, ...choice });
    setReason(saved ? message : "Tab storage is unavailable. Copy your brief before signing in.");
  };

  return <div id="top" className={`${styles.home} ${publicFont.variable}`}>
    <header className={styles.header}>
      <Brand />
      <Navigation />
      <button type="button" aria-haspopup="dialog" onClick={() => begin("Open your UseByDev workspace.")}>Sign in</button>
    </header>
    <main>
      <Hero input={input} prompt={prompt} update={update} begin={begin} />
      <Featured begin={begin} blocked={!!reason || !!panel || !!recovery} />
      <Templates prompt={prompt} useIdea={text => { update(text); describe(); }} />
      <Details show={setPanel} describe={describe} />
    </main>
    <Footer home show={setPanel} />
    {panel && <HomePanel panel={panel} describe={describe} close={() => setPanel(undefined)} />}
    {recovery
      ? <SignIn recovery={recovery} close={() => router.replace("/")} />
      : reason && <SignIn reason={reason} close={() => { saveHomeDraft({ prompt }); setReason(""); }} />}
  </div>;
}
