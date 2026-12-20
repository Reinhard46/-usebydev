import { openAIKeyError } from "../../connections/openai-key";
import { Check, Copy, Eye, EyeOff, Lock, Power, RefreshCw, Send, Unplug, X } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import { Brand, details, Indicator } from "./brand";
import type { Run } from "./api-keys";
import type { Provider, State } from "../../connections/types";

type Props = {
  id: Provider; state?: State; origin?: string; twoFactor?: boolean;
  busy: string; error: string; run: Run; close: () => void;
  onModelSave: (phase: "pending" | "saved" | "failed") => void;
};

function NewKey({ field, stripe, configured, locked }: {
  field: RefObject<HTMLInputElement | null>; stripe: boolean; configured: boolean; locked: boolean;
}) {
  const [visible,setVisible] = useState(false);
  return <div className="ak-key">
    <input id="ak-provider-key" ref={field} data-1p-ignore="true" data-lpignore="true" data-bwignore="true"
      autoCapitalize="none" autoCorrect="off" aria-label={stripe ? "Secret key" : "API key"} autoComplete="off" spellCheck={false}
      type={visible ? "text" : "password"} readOnly={locked} maxLength={1024}
      onBlur={() => setVisible(false)}
      placeholder={stripe ? "sk_test_…" : configured ? "New API key" : "Paste your API key"} />
    <button type="button" aria-label={visible ? "Hide new key" : "Show new key"} aria-pressed={visible}
      onMouseDown={e => e.preventDefault()} onClick={() => {
        field.current?.focus({ preventScroll: true });
        setVisible(!visible);
      }} onBlur={() => setVisible(false)}>
      {visible ? <EyeOff/> : <Eye/>}
    </button>
  </div>;
}

function label(model: string) {
  return model.replace(/^gpt-/,"GPT-").replace(/-(mini|nano|pro|chat|latest|terra|astra|sol|luna)\b/g,
    (_,name: string) => " " + name[0].toUpperCase() + name.slice(1));
}

function Models({ state, busy, perform, onModelSave }: {
  state?: State; busy: string; perform: Run; onModelSave: Props["onModelSave"];
}) {
  const [candidate,setCandidate] = useState("");
  const [message,setMessage] = useState("Hey, I’ve just set up the connection with you and I need to test you. Can you please tell me — am I connected to you yet?");
  const [reply,setReply] = useState("");
  const finishModel = useEffectEvent((model: string, saved: boolean) => {
    // A newer radio selection may have arrived while the request was in flight.
    if (candidate !== model) return;
    setCandidate("");
    onModelSave(saved ? "saved" : "failed");
  });
  const saveModel = useEffectEvent(async (model: string) => {
    const result = await perform("model",{ model });
    finishModel(model,!!result);
  });
  useEffect(() => {
    if (!candidate || busy) return;
    const timer = window.setTimeout(() => void saveModel(candidate),180);
    return () => window.clearTimeout(timer);
  },[candidate,busy]);
  const active = candidate || state?.model;
  const available = !!state?.configured && !!state?.models?.length;

  return <>
    <section>
      <div className="ak-row ak-wrap"><h3>Supported models</h3>
        <button className="ak-btn" disabled={!state?.configured || !!busy || !!candidate} onClick={() => perform("test")}><RefreshCw/>Refresh</button>
        {available && <span className="ak-tag">Available to your key</span>}
      </div>
      <p className="ak-hint">Text models available to this project, newest first. Selecting a model saves your default. Send a test to check that it can reply.</p>
      <div className="ak-models" role="radiogroup" aria-label="Default OpenAI model">
        {available ? state.models!.map(model => <label key={model} className="ak-model" data-active={model === active}>
          <input type="radio" name="default-model" checked={model === active} disabled={!!busy && busy !== "model"}
            onChange={() => { onModelSave("pending"); setCandidate(model); setReply(""); }} />
          <strong>{label(model)}</strong>
          <span>{model.includes("nano") ? "Lightweight" : model.includes("mini") ? "Fast & efficient" :
            model.includes("pro") || model.startsWith("o") ? "Reasoning" : "General purpose"}</span>
        </label>) : <p className="ak-empty">Connect OpenAI to load your available models.</p>}
      </div>
    </section>
    <section>
      <h3>Test the connection — chat with the model</h3>
      <div className="ak-chat">
        <div role="status">{reply || (busy === "chat" ? "Waiting for a reply…" :
          "Send the message below to confirm OpenAI answers you" + (active ? " (" + active + ")" : "") + ". This test uses your API quota.")}</div>
        <div className="ak-row">
          <textarea value={message} aria-label="Test message" maxLength={2000} rows={2} readOnly={busy === "chat"}
            onChange={event => setMessage(event.target.value)} />
          <button className="ak-btn ak-plain" aria-label="Send test message" disabled={!available || !message.trim() || !!busy || !!candidate}
            onClick={async () => {
              setReply("");
              const result = await perform("chat",{ message });
              if (result?.reply) setReply(result.reply);
            }}><Send/></button>
        </div>
      </div>
    </section>
  </>;
}

function MailTest({ state, busy, perform }: { state?: State; busy: string; perform: Run }) {
  const [to,setTo] = useState("");
  const [subject,setSubject] = useState("UseByDev — Senditto test email");
  const [message,setMessage] = useState("Hello,\n\nThis is a test email from UseByDev.\n\nIf you are reading it, Senditto is connected and sending.\n\n— UseByDev");
  const attempt = useRef("");
  const locked = busy === "email";
  return <section className="ak-mail" onChange={() => { attempt.current = ""; }}>
    <h3>Testing</h3>
    <p className="ak-hint">Test checks your key without sending email. To try delivery, enter a recipient and send the template below.</p>
    <button className="ak-btn" disabled={!state?.configured || !!busy} onClick={() => perform("test")}><Power/>Test</button>
    <label>To<input type="email" value={to} onChange={e => setTo(e.target.value)} readOnly={locked} maxLength={254} placeholder="Send it to…" /></label>
    <label>Subject<input value={subject} readOnly={locked} onChange={e => setSubject(e.target.value)} maxLength={160} /></label>
    <label>Message<textarea aria-label="Message" value={message} readOnly={locked} onChange={e => setMessage(e.target.value)} rows={7} maxLength={4000} /></label>
    <button className="ak-btn" disabled={!!busy || !state?.configured || !to.trim() || !subject.trim() || !message.trim()}
      onClick={async () => {
        attempt.current ||= crypto.randomUUID();
        if (await perform("email",{ to,subject,message,requestId:attempt.current })) attempt.current = "";
      }}><Send/>{locked ? "Sending…" : "Send test email"}</button>
    {state?.testedMail && <>
      <p className="ak-hint">{state.delivering ? "Senditto is handling account messages and verification codes. Turning this off restores the previous mail configuration." :
        "After confirming delivery in your inbox, enter your owner password above to use Senditto for account messages and verification codes."}</p>
      <button className="ak-btn" disabled={!!busy} onClick={() => perform("accountMail")}><Lock/>
        {state.delivering ? "Stop account email" : "Use for account email"}</button>
    </>}
  </section>;
}

function Endpoint({ url }: { url: string }) {
  const [copied,setCopied] = useState("");
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(""),2200);
    return () => window.clearTimeout(timer);
  },[copied]);
  return <div className="ak-row ak-endpoint">
    <code>{url || "Checking endpoint…"}</code>
    <button className="ak-btn" disabled={!url} onClick={async () => {
      try { await navigator.clipboard.writeText(url); setCopied("Copied"); }
      catch { setCopied("Select URL"); }
    }}>{copied === "Copied" ? <Check/> : <Copy/>}{copied || "Copy"}</button>
  </div>;
}

export default function ProviderPanel({ id, state, origin, twoFactor, busy, error, run, close, onModelSave }: Props) {
  const key = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const code = useRef<HTMLInputElement>(null);
  const signing = useRef<HTMLInputElement>(null);
  const publishable = useRef<HTMLInputElement>(null);
  const sender = useRef<HTMLInputElement>(null);
  const disconnect = useRef<HTMLButtonElement>(null);
  const [confirm,setConfirm] = useState(false);
  const [hasSigning,setHasSigning] = useState(false);
  const [message,setMessage] = useState("");
  const [localError,setLocalError] = useState("");
  const stripe = id === "stripe";
  const mail = id === "senditto";
  const openAI = id === "openai";
  const [connectionFeedback,setConnectionFeedback] = useState(true);
  const locked = !!busy || !state;
  const configured = state?.configured;
  const endpoint = origin ? origin + "/api/webhooks/" + id : "";

  const perform: Run = async (action,data) => {
    if (openAI) setConnectionFeedback(action === "connect" || action === "disconnect");
    setLocalError("");
    setMessage("");
    const protectedAction = ["connect","signing","disconnect","accountMail"].includes(action);
    if (action === "connect") {
      if (openAI) {
        const issue = openAIKeyError(key.current?.value ?? "",password.current?.value);
        if (issue) {
          setLocalError(issue);
          key.current?.focus();
          return;
        }
      }
      if (!key.current?.value.trim()) {
        setLocalError("Enter your new key.");
        key.current?.focus();
        return;
      }
      data = { key:key.current.value, sender:sender.current?.value, publishable:publishable.current?.value,
        signing:stripe ? signing.current?.value.trim() : undefined };
    }
    if (protectedAction) {
      if (!password.current?.value || twoFactor && !code.current?.value) {
        setLocalError("Confirm this change with your owner credentials.");
        if (openAI) setLocalError(!password.current?.value ? "Enter your UseByDev owner password." : "Enter your authentication code.");
        (!password.current?.value ? password : code).current?.focus();
        return;
      }
      data = { ...data, password:password.current.value, code:code.current?.value };
    }
    const result = await run(action,data);
    if (result) {
      setMessage(result.message || "");
      if (protectedAction) {
        const clear = [password,code];
        if (action === "connect" || action === "disconnect") clear.push(key,publishable,sender);
        if (action === "signing" || action === "disconnect" || (stripe && action === "connect")) {
          clear.push(signing);
          setHasSigning(false);
        }
        for (const ref of clear) if (ref.current) ref.current.value = "";
      }
      if (action === "disconnect") setConfirm(false);
    }
    return result;
  };

  const secret = <div className="ak-field">
    <label htmlFor="ak-signing">{stripe ? "Webhook signing secret" : "Signing secret from Senditto"}{state?.signed && <span> · set</span>}</label>
    <div className="ak-row ak-stack">
      <input id="ak-signing" ref={signing} type="password" autoComplete="off" maxLength={512} readOnly={locked}
        onChange={e => setHasSigning(!!e.target.value.trim())} placeholder="whsec_…" />
      <button className="ak-btn" disabled={locked || !configured || !hasSigning}
        onClick={() => perform("signing",{ signing: signing.current?.value })}>{stripe ? "Save webhook secret" : "Save signing secret"}</button>
    </div>
  </div>;

  const keyField = <NewKey field={key} stripe={stripe} configured={!!configured} locked={locked}/>;
  const feedback = <div role="status" className="ak-feedback" data-error={!!(localError || error)}>
    {localError || error || (busy ? "Working…" : message)}
  </div>;
  const controls = <div className="ak-row ak-wrap">
    <button className="ak-btn ak-plain" disabled={openAI ? !state : locked}
      aria-disabled={openAI && locked ? true : undefined} type={openAI ? "submit" : "button"}
      onClick={openAI ? undefined : () => perform("connect")}><Lock/>
      {busy === "connect" ? "Checking…" : configured && stripe ? "Replace keys" : "Connect"}</button>
    {!mail && <button type="button" className="ak-btn" disabled={locked || !configured}
      title={openAI && !configured ? "Connect OpenAI first to test the saved key" : undefined} onClick={() => perform("test")}><Power/>Test</button>}
    {configured && <button className="ak-btn" ref={disconnect} type="button" disabled={locked} aria-label="Disconnect"
      title="Disconnect" onClick={() => setConfirm(true)}><Unplug/>{stripe && "Disconnect"}</button>}
  </div>;

  return <article className="ak-panel" data-provider={id}>
    <header className="ak-row">
      <Brand id={id}/><div className="ak-title"><h1>{details[id].name}</h1><p>{details[id].description}</p></div>
      <Indicator state={state}/><button className="ak-btn ak-close" aria-label="Close provider" onClick={close} aria-disabled={!!busy && busy !== "model"}><X/></button>
    </header>
    <div className="ak-body">
      <section>
        <h3>Connection</h3>
        <div className="ak-note" data-good={!!state?.healthy}>
          {!state ? "Waiting for connection status…" : configured ? <>
            <b>{state.healthy ? "Configured" : "Last check failed"}</b>
            {stripe && " · " + state.mode + " mode · webhook " + (state.received ? "verified" : state.signed ? "set" : "not set")}
            {mail && state.delivering && " · Account email enabled"}
            {" · "}Credentials are encrypted on the server. Saved keys stay private.
            {(state.signed || state.delivering) && <span className="ak-caution">Replacing the key resets the webhook{state.delivering && " and pauses account mail"}.</span>}
          </> : openAI ? "Connect verifies your key and loads models. Test checks the saved key." :
            "No key configured. Connect to verify your credentials and save them encrypted on the server."}
        </div>
        {mail && <label>Sender address<input type="email" ref={sender} autoComplete="off" maxLength={254} readOnly={locked}
          placeholder={configured ? "Keep current sender" : "Registered sender"} /></label>}
        {stripe && <label>Publishable key<input autoComplete="off" ref={publishable} type="password" maxLength={512} readOnly={locked} placeholder="pk_test_…" /></label>}
        {stripe && <label className="ak-caption" htmlFor="ak-provider-key">Secret key</label>}
        {openAI ? <form className="ak-openai-key" method="post" autoComplete="off"
            onInput={() => setLocalError("")}
            onSubmit={event => { event.preventDefault(); password.current?.focus(); }}>
            <label className="ak-caption" htmlFor="ak-provider-key">OpenAI API key</label>
            {keyField}
          </form> : keyField}
        {stripe && <>
          {secret}
          <p className="ak-hint">Use the signing secret from Stripe for this endpoint. You can update it separately with your owner password.</p>
          <Endpoint url={endpoint}/>
        </>}
        {openAI ? <>
          <form className="ak-row ak-stack ak-auth ak-owner-check" method="post"
            onInput={() => setLocalError("")}
            onSubmit={event => {
              event.preventDefault();
              if (!locked && !confirm) void perform("connect");
            }}>
            <label className="ak-caption">UseByDev owner password
              <input type="password" ref={password} aria-label="Owner password" autoComplete="current-password"
                placeholder="Enter your UseByDev password" maxLength={128} readOnly={locked}/>
            </label>
            {twoFactor && <label className="ak-caption ak-otp">2FA code
              <input ref={code} type="password" inputMode="numeric" maxLength={6} autoComplete="one-time-code"
                placeholder="6 digits" aria-label="Authentication code" readOnly={locked}/>
            </label>}
            {controls}
          </form>
          <div className="ak-connection-feedback">{connectionFeedback && feedback}</div>
        </> : <div className="ak-row ak-stack ak-auth">
          <input type="password" autoComplete="off" ref={password} aria-label="Owner password" placeholder="Owner password (to save)" maxLength={128} readOnly={locked} />
          {twoFactor && <input ref={code} type="password" inputMode="numeric" maxLength={6} autoComplete="off" className="ak-code" placeholder="2FA code" aria-label="Authentication code" readOnly={locked}/>}
          {!stripe && controls}
        </div>}
        {stripe && controls}
        {confirm && <div className="ak-confirm ak-row ak-wrap" role="group" aria-label="Confirm disconnect" onKeyDown={e => {
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setConfirm(false); disconnect.current?.focus(); }
        }}>
          <span>Remove saved {details[id].name} credentials{state?.delivering ? " and stop Senditto account email" : ""}?</span>
          <button className="ak-btn" disabled={locked} onClick={() => { setConfirm(false); disconnect.current?.focus(); }}>Cancel</button>
          <button className="ak-btn" disabled={locked} onClick={() => perform("disconnect")}>Confirm disconnect</button>
        </div>}
      </section>
      {mail && <>
        <section>
          <div className="ak-row ak-top"><h3>Webhook</h3><span className="ak-status" data-ok={!!state?.received}>
            {state?.received ? "Connected" : state?.signed ? "Waiting" : "Not set"}</span></div>
          <div className="ak-note" data-good={!!state?.received}>{state?.received ? "Webhook connected. Senditto delivered a verified event." :
            "Add this endpoint in Senditto, then save the signing secret. A verified event confirms delivery."}</div>
          <p className="ak-caption">Endpoint URL</p><Endpoint url={endpoint}/>{secret}
        </section>
        <MailTest state={state} busy={busy} perform={perform}/>
      </>}
      {id === "openai" && <Models state={state} busy={busy} perform={perform} onModelSave={onModelSave}/>}
      {(!openAI || !connectionFeedback) && feedback}
    </div>
  </article>;
}
