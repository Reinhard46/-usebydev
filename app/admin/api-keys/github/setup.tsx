"use client";

import { useEffect, useRef, useState } from "react";

export default function Setup({ incomplete }: { incomplete: boolean }) {
  const [notice, setNotice] = useState(incomplete ? "Registration didn't finish. Check your GitHub Apps before retrying." : "");
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    function resume() {
      active.current?.abort();
      active.current = null;
      setBusy(false);
    }
    window.addEventListener("pageshow", resume);
    return () => { window.removeEventListener("pageshow", resume); active.current?.abort(); };
  }, []);
  async function register() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/github", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
        cache: "no-store", redirect: "error",
      });
      if (!response.ok) throw new Error();
      const { state, manifest } = await response.json();
      if (controller.signal.aborted) return;
      const form = document.createElement("form");
      form.method = "post";
      form.action = "https://github.com/settings/apps/new?state=" + encodeURIComponent(state);
      const field = document.createElement("input");
      field.type = "hidden";
      field.name = "manifest";
      field.value = JSON.stringify(manifest);
      form.append(field);
      document.body.append(form);
      form.submit();
      form.remove();
    } catch {
      if (controller.signal.aborted) return;
      active.current = null;
      setBusy(false);
      setNotice("Couldn't start setup. Refresh this page and check your owner login.");
    }
  }
  return <>
    <button type="button" className="ak-btn" disabled={busy} onClick={register}>Set up GitHub</button>
    <p role="status" style={{ minHeight: "1.5em" }}>{busy ? "Opening GitHub…" : notice}</p>
  </>;
}
