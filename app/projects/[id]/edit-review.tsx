import { Check, Columns2, Files, Maximize2, Minimize2, Monitor, Smartphone, Undo2, X } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { WebsiteFile } from "../website-code-data";
import { sameWebsiteFile } from "../website-code-data";
import WebsiteFrame, { type PreviewReport } from "../website-frame";

export function PreviewChecks({ report, failed, retry, onFix }: {
  report?: PreviewReport; failed?: boolean; retry?: () => void; onFix?: (prompt: string) => void;
}) {
  if (!report || failed) return <div className="build-report" role="status">{failed
    ? <>The preview didn’t load. {retry && <button type="button" className="talk-preview" onClick={retry}>Retry preview</button>}</>
    : "Waiting for preview checks…"}</div>;
  const { images, pending, links, buttons, overflow } = report;
  const checks = [
    { title: "Images loaded", issue: images ? images + (images === 1 ? " image failed to load" : " images failed to load") :
      pending ? "Waiting for images" : "", waiting: !!pending && !images },
    { title: "Section links checked", issue: links ? links + (links === 1 ? " missing link target" : " missing link targets") : "" },
    { title: "Button labels checked", issue: buttons ? buttons + (buttons === 1 ? " unnamed button" : " unnamed buttons") : "" },
    { title: "Content fits this width", issue: overflow ? "Content extends past the screen" : "" },
  ];
  const issues = checks.filter(check => check.issue && !check.waiting);
  const passed = checks.filter(check => !check.issue).length;
  return <details className="build-report" data-warning={issues.length > 0}>
    <summary>{issues.length ? "Preview needs attention" : pending ? "Checking preview…" : "Preview checks passed"}
      <span> · {passed}/{checks.length}</span></summary>
    <ul>{checks.map(({title, issue, waiting}) => <li key={title} data-pass={!issue}>
      <span aria-hidden="true">{!issue ? "✓" : waiting ? "…" : "!"}</span> {issue || title}
    </li>)}</ul>
    {issues.length > 0 && onFix && <button className="talk-preview" type="button" onClick={() =>
      onFix("Fix these preview issues and preserve the rest of the page. " + issues.map(check => check.issue).join(". ") + ".")
    }>Add fixes to chat</button>}
    <p>Checks cover the current preview width. Try the main actions before publishing.</p>
  </details>;
}

function excerpt(previous: string, next: string) {
  let start = 0;
  let end = 0;
  const length = Math.min(previous.length, next.length);
  while (start < length && previous[start] === next[start]) start++;
  while (end < length - start && previous[previous.length - 1 - end] === next[next.length - 1 - end]) end++;
  const extract = (text: string) => {
    const begin = Math.max(0, start - 40);
    const limit = Math.min(text.length - end + 40, text.length, begin + 1200);
    return (begin ? "…" : "") + text.slice(begin, limit) + (limit < text.length ? "…" : "");
  };
  return { before: extract(previous), after: extract(next) };
}

export function EditReview({ before, after, disabled, undo }: {
  before: WebsiteFile[]; after: WebsiteFile[]; disabled: boolean;
  undo: () => Promise<string>;
}) {
  const [comparing, setComparing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const changes = useMemo(() => Array.from(new Set([...before, ...after].map(f => f.path))).flatMap(path => {
    const old = before.find(f => f.path === path);
    const next = after.find(f => f.path === path);
    if (sameWebsiteFile(old, next)) return [];
    const sample = excerpt(old && "text" in old ? old.text : "", next && "text" in next ? next.text : "");
    return [{ path, status: !old ? "Added" : !next ? "Removed" : "Changed", ...sample }];
  }), [before, after]);
  if (!changes.length) return null;
  const count = changes.length + (changes.length === 1 ? " file" : " files");
  async function restore() {
    if (disabled || busy) return;
    setError("");
    setBusy(true);
    try {
      const issue = await undo();
      setError(issue);
      if (!issue) setComparing(false);
    } catch {
      setError("Could not check this version. Reopen the project and try again.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="edit-review">
    <div className="edit-review-bar">
      <span><Files size={16} aria-hidden="true" />Edited {count}</span>
      <button type="button" className="compare-trigger" aria-haspopup="dialog" onClick={() => setComparing(true)}>
        <Columns2 size={14} aria-hidden="true" />Compare
      </button>
      <button type="button" aria-label="Undo last edit" disabled={busy || disabled} onClick={restore}>
        <Undo2 size={14} aria-hidden="true" />{busy ? "Checking…" : "Undo"}</button>
    </div>
    {comparing ? <CompareChanges before={before} after={after} count={count} busy={busy}
      disabled={disabled} error={error} restore={restore} close={() => setComparing(false)}>
      <div className="edit-excerpts">
        {changes.map(change => <section key={change.path}>
          <strong>{change.status} · {change.path}</strong>
          {change.before && <><small>Before</small><pre>{change.before}</pre></>}
          {change.after && <><small>After</small><pre>{change.after}</pre></>}
        </section>)}
        <p>Excerpts show the changed area. Open Code for the full files.</p>
      </div>
    </CompareChanges> : error && <p role="alert">{error}</p>}
  </div>;
}

function CompareChanges({ before, after, count, busy, disabled, error, restore, close, children }: {
  before: WebsiteFile[]; after: WebsiteFile[]; count: string; busy: boolean; disabled: boolean;
  error: string; restore: () => void; close: () => void; children: React.ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [files, setFiles] = useState(false);
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width:760px)").matches);
  const [full, setFull] = useState("");
  const [side, setSide] = useState("After");
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className="edit-compare" aria-label="Compare changes"
    onCancel={event => {
      event.preventDefault();
      if (full && !files) setFull("");
      else if (!busy) close();
    }}>
    <header>
      <h2>Compare changes</h2>
      <div role="group" aria-label="Comparison view">
        <button type="button" aria-pressed={!files} onClick={() => setFiles(false)}>
          <Columns2 size={16} /><span className="compare-wide">Side by side</span><span className="compare-narrow">Preview</span>
        </button>
        <button type="button" aria-pressed={files} onClick={() => setFiles(true)}><Files size={16} />Files</button>
      </div>
      {!files && <div role="group" aria-label="Preview size">
        <button type="button" aria-label="Desktop" aria-pressed={!mobile} onClick={() => setMobile(false)}><Monitor size={17} /></button>
        <button type="button" aria-label="Mobile" aria-pressed={mobile} onClick={() => setMobile(true)}><Smartphone size={17} /></button>
      </div>}
      <button type="button" aria-label="Close comparison" disabled={busy} onClick={close}><X size={18} /></button>
    </header>
    <div className="compare-content">
      {files && children}
      <div className="compare-pair" hidden={files} data-full={!!full}>
        <div className="compare-narrow" role="group" aria-label="Preview version">
          {["Before", "After"].map(name => <button type="button" key={name} aria-pressed={side === name}
            onClick={() => { setFull(""); setSide(name); }}>{name}</button>)}
        </div>
        {(["Before", "After"] as const).map(name =>
          <section key={name} aria-label={name} data-current={name === "After"} data-visible={name === (full || side)}
            hidden={!!full && full !== name}>
            <div className="compare-label">
              <strong>{name}</strong><span>{name === "Before" ? "Previous version" : "Current preview"}</span>
              <button type="button" aria-label={full ? "Show both versions" : "Expand " + name}
                onClick={() => { setSide(name); setFull(full ? "" : name); }}>
                {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              </button>
            </div>
            <ComparePreview files={name === "Before" ? before : after} mobile={mobile} />
          </section>)}
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
    <footer>
      <span>{count} changed</span>
      <button type="button" disabled={disabled || busy} onClick={restore}>
        <Undo2 size={15} />{busy ? "Checking…" : "Undo changes"}</button>
      <button type="button" disabled={busy} onClick={close}><Check size={16} />Keep current version</button>
    </footer>
  </dialog>;
}

// Keep the desktop layout even when a comparison column is narrower than the site's breakpoints.
function ComparePreview({ files, mobile }: { files: WebsiteFile[]; mobile: boolean }) {
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = viewport.current!;
    const resize = () => {
      if (box.clientWidth) box.style.setProperty("--compare-scale", String(Math.min(1, box.clientWidth / 1152)));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return <div className="compare-viewport" ref={viewport}>
    <WebsiteFrame files={files} section="" mobile={mobile} preventOverscroll />
  </div>;
}
