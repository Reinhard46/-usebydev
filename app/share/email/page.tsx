"use client";

import { useSyncExternalStore } from "react";
import { ArrowUpRight, Mail } from "lucide-react";

function subscribeToDraft(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export default function EmailDraftPage() {
  const fragment = useSyncExternalStore(subscribeToDraft, () => window.location.hash.slice(1), () => "");
  const params = new URLSearchParams(fragment);
  const subject = (params.get("subject") ?? "").replace(/\s+/g, " ").trim();
  const body = params.get("body") ?? "";
  const mailto = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const isApple = params.get("app") === "apple";

  return <main className="grid min-h-dvh place-items-center p-5">
    <section className="grid w-full max-w-lg gap-5 rounded-2xl border border-[var(--line)] bg-[var(--rail)] p-6 shadow-xl" aria-labelledby="email-draft-title">
      <header className="flex items-center gap-3">
        <span className="rounded-xl bg-[#245388] p-2.5 text-white"><Mail size={21} aria-hidden="true" /></span>
        <h1 id="email-draft-title" className="text-lg font-semibold">{isApple ? "Apple Mail draft" : "Email draft"}</h1>
      </header>
      <p className="text-sm text-[var(--muted)]">{isApple ? "The draft opens in Apple Mail when Apple Mail is your default email app." : "Open your default email app to address and send this draft."}</p>
      <label className="grid gap-1.5 text-sm font-medium">Subject
        <input className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 font-normal" readOnly value={subject} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">Message
        <textarea className="resize-y rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 font-normal" rows={5} readOnly value={body} />
      </label>
      <a className="secondary justify-self-start" href={mailto}>Open mail app <ArrowUpRight size={16} aria-hidden="true" /></a>
    </section>
  </main>;
}
