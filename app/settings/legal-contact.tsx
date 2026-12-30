"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import AppSelect from "../ui/app-select";
import { contactMessageLimit, contactTopics, readContact } from "./legal-contact-data";
import type { ContactItem } from "./legal-contact-data";
import "./legal-contact.css";

const api = "/api/auth/workspace-legal/";

const options = Object.entries(contactTopics).map(([value, label]) => ({ value, label }));

export function ContactForm({ onBusy, publicForm = false }: { onBusy?: (busy: boolean) => void; publicForm?: boolean }) {
  const guest = publicForm || !!onBusy;
  const id = useId();
  const [selectedTopic, setSelectedTopic] = useState("product");
  const pending = useRef(false);
  const previous = useRef<{ key: string; id: string } | null>(null);
  const [status, setStatus] = useState<"sending" | "sent" | "error" | "invalid" | "limited">();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = fields.get("email");
    const topic = fields.get("topic");
    const message = fields.get("message") || undefined;
    const key = JSON.stringify([email, topic, message]);
    if (previous.current?.key !== key) previous.current = { key, id: crypto.randomUUID() };
    const request = readContact({ email, topic, message, requestId: previous.current.id });
    if (!request || (guest && !request.message)) return setStatus("invalid");
    pending.current = true;
    onBusy?.(true);
    setStatus("sending");
    try {
      const response = await fetch(api + "contact", {
        signal: AbortSignal.timeout(20000),
        method: "POST", headers: { "Content-Type": "application/json", "X-Contact-Form": "legal" },
        body: JSON.stringify(request), cache: "no-store",
      });
      if (response.status === 429) return setStatus("limited");
      if (!response.ok || (await response.json()).received !== true) throw new Error();
      previous.current = null;
      form.reset();
      setSelectedTopic("product");
      setStatus("sent");
    } catch {
      setStatus("error");
    } finally {
      pending.current = false;
      onBusy?.(false);
    }
  }

  const fields = <>
    <p>You can send a request without an account. We’ll save it in the support inbox for review.</p>
    {!guest && <p>We’ll verify your identity before discussing account details or acting on a request.</p>}
    <form onSubmit={submit} aria-label="Request a reply" onChange={() => setStatus(undefined)}>
      <label>Reply email<input name="email" type="email" autoComplete="email" maxLength={254} required readOnly={status === "sending"} /></label>
      {guest ? <div onMouseDown={event => {
        // A tap synthesizes a mouse press that can move focus to the dialog and dismiss the list before click.
        if (event.target instanceof Element && event.target.closest('[role="option"]')) event.preventDefault();
      }}>
        <label htmlFor={id}>Topic</label>
        <input type="hidden" name="topic" value={selectedTopic} />
        <AppSelect id={id} label="Topic" value={selectedTopic} options={options} disabled={status === "sending"}
          onChange={value => { setSelectedTopic(value); setStatus(undefined); }} />
      </div> : <label>Topic<select name="topic" disabled={status === "sending"}>
        {Object.entries(contactTopics).map(([key, title]) => <option value={key} key={key}>{title}</option>)}
      </select></label>}
      <label className="contact-message">Message{!guest && " (optional)"}
        <textarea name="message" maxLength={contactMessageLimit} required={guest} rows={4}
          placeholder="How can we help?" readOnly={status === "sending"} aria-describedby={id + "-note"} />
      </label>
      <small id={id + "-note"}>Leave out passwords and private details. We remove your message and email from this inbox when the request closes.</small>
      <button type="submit" className="secondary" aria-disabled={status === "sending"}>{guest ? "Send message" : "Request a reply"}</button>
    </form>
    <p className="contact-feedback" role={status === "error" || status === "invalid" || status === "limited" ? "alert" : "status"}>
      {status === "sending" ? "Sending request…" : status === "sent" ? "Support received your request."
        : status === "limited" ? "Too many requests. Please try again later."
        : status === "invalid" ? "Check your email, topic and message."
        : status === "error" ? "We couldn’t confirm receipt. Try again." : ""}
    </p>
  </>;
  if (guest) return <div className="legal-contact">{fields}</div>;
  return <details className="legal-contact support-card appearance-card">
    <summary id="privacy-contact">Privacy and account help without signing in</summary>
    {fields}
  </details>;
}

export function ContactInbox({ account }: { account: string }) {
  const [items, setItems] = useState<ContactItem[]>();
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [closing, setClosing] = useState("");
  const [confirmId, setConfirmId] = useState("");
  const confirmation = useRef<HTMLDialogElement>(null);
  const refreshButton = useRef<HTMLButtonElement>(null);
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    try {
      const r = await fetch(api + "inbox", {
        signal: controller.signal, headers: { "X-Legal-Account": account }, cache: "no-store",
      });
      if (!r.ok) throw new Error();
      const data = await r.json();
      if (data.account !== account || !Array.isArray(data.items)
        || data.items.some((item: ContactItem) => !readContact(item) || !Number.isFinite(Date.parse(item.createdAt)))) throw new Error();
      if (!controller.signal.aborted) {
        setItems(data.items);
        setMore(data.more);
        setFailed(false);
      }
    } catch {
      if (!controller.signal.aborted) { setItems(undefined); setFailed(true); }
    }
  }, [account]);
  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active.current?.abort();
      window.removeEventListener("focus", refresh);
    };
  }, [refresh]);

  async function close(requestId: string) {
    if (closing || !requestId) return;
    setClosing(requestId);
    try {
      const r = await fetch(api + "handled", {
        method: "POST", headers: { "Content-Type": "application/json", "X-Legal-Account": account },
        body: JSON.stringify({ requestId }),
      });
      if (!r.ok || (await r.json()).account !== account) throw new Error();
      confirmation.current?.close();
      refreshButton.current?.focus({ preventScroll: true });
      await refresh();
    } catch {
      confirmation.current?.close();
      setItems(undefined);
      setFailed(true);
    }
    finally { setClosing(""); }
  }

  return <details className="legal-contact">
    <summary>Guest contact requests{items ? ` (${items.length}${more ? "+" : ""})` : ""}</summary>
    <p>Addresses are unverified. Verify identity separately before sharing data or changing an account. Reply using your support mailbox.</p>
    <button ref={refreshButton} type="button" className="secondary" onClick={refresh}>Refresh requests</button>
    <dialog ref={confirmation} className="contact-confirm" aria-labelledby="contact-confirm-title"
      onCancel={event => { if (closing) event.preventDefault(); }} onClose={() => setConfirmId("")}>
      <h3 id="contact-confirm-title">Close this request?</h3>
      <p>This removes the reply address and message from the guest inbox.</p>
      <div>
        <button type="button" className="secondary" disabled={!!closing} onClick={() => confirmation.current?.close()}>Cancel</button>
        <button type="button" className="secondary" disabled={!!closing} onClick={() => void close(confirmId)}>
          {closing ? "Closing…" : "Close request"}
        </button>
      </div>
    </dialog>
    {failed && <p role="alert">Could not confirm the request list. Refresh to retry.</p>}
    {items?.map((item) => <div className="contact-entry" key={item.requestId}>
      <p><strong>{contactTopics[item.topic]}</strong> · {new Date(item.createdAt).toLocaleString()}</p>
      <a href={"mailto:" + encodeURIComponent(item.email).replace("%40", "@")}>{item.email}</a>
      {item.message && <p className="contact-body" dir="auto">{item.message}</p>}
      <button type="button" className="secondary" disabled={!!closing} onClick={() => {
        setConfirmId(item.requestId);
        confirmation.current?.showModal();
      }}>Close request</button>
    </div>)}
  </details>;
}
