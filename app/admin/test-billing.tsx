"use client";

import { useState, useRef, useEffect } from "react";

export function TestBilling({account}:{account:string}) {
  const [state, setState] = useState<"ready" | "active" | "review">();
  const [notice, setNotice] = useState("Checking Stripe test mode…");
  const [busy,setBusy] = useState(true);
  const pending = useRef<AbortController | null>(null);
  const run = useRef<(start:boolean) => void>(() => {});

  useEffect(() => {
    async function check(start:boolean) {
      if (pending.current) return;
      const controller = new AbortController();
      pending.current = controller;
      setBusy(true);
      setNotice(start ? "Opening Stripe test mode…" : "Checking Stripe test mode…");
      try {
        const response = await fetch("/api/billing",{
          method:start ? "POST" : "GET", cache:"no-store",redirect:"error",
          headers:{"x-build-account":encodeURIComponent(account)},
          signal:AbortSignal.any([controller.signal,AbortSignal.timeout(21000)]),
        });
        if (!response.ok) {
          if (controller.signal.aborted) return;
          setState(undefined);
          setNotice(response.status === 404 ? "Add a recurring Stripe test price to enable checkout testing."
            : response.status === 409 ? "Check the Stripe test connection and recurring price."
            : response.status === 429 ? "Too many checks. Wait a minute and try again."
            : "Could not check Stripe. Try again.");
          return;
        }
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (start) {
          const url = new URL(data.url);
          if (!["https://billing.stripe.com","https://checkout.stripe.com"].includes(url.origin)) throw new Error();
          window.location.assign(url.href);
          return;
        }
        if (!["ready","active","review"].includes(data.state)) throw new Error();
        setState(data.state);
        setNotice(data.state === "active" ? "Test subscription active." :
          data.state === "review" ? "Review the test subscription in Stripe." : "Ready for a test checkout." +
            (typeof data.priceLabel === "string" ? " " + data.priceLabel + "." : " Review pricing at Stripe."));
      } catch {
        if (controller.signal.aborted) return;
        setState(undefined);
        setNotice("Check the Stripe test connection, recurring price and customer portal, then retry.");
      } finally {
        if (pending.current === controller) {
          pending.current = null;
          setBusy(false);
        }
      }
    }
    run.current = check;
    const refresh = () => void check(false);
    refresh();
    window.addEventListener("pageshow",refresh);
    window.addEventListener("focus",refresh);
    return () => {
      pending.current?.abort();
      pending.current = null;
      window.removeEventListener("pageshow",refresh);
      window.removeEventListener("focus",refresh);
    };
  },[account]);

  return <section className="owner-build-metrics">
    <h2>Stripe subscription test</h2>
    <p>Owner only. This test cannot charge customers or change their plans.</p>
    <p role="status" style={{minHeight:"3em"}}>{notice}</p>
    <button type="button" className="secondary" aria-disabled={busy} onClick={()=>{if (!busy) run.current(!!state);}}>
      {state === "ready" ? "Open test checkout" : state ? "Manage test subscription" : "Check test setup"}
    </button>
  </section>;
}
