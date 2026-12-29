import { Files, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { WebsiteFile } from "../website-code-data";
import { sameWebsiteFile } from "../website-code-data";
import type { PreviewReport } from "../website-frame";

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
  const [expanded, setExpanded] = useState(false);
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
  return <div className="edit-review">
    <div className="edit-review-bar">
      <span><Files size={16} aria-hidden="true" />Edited {changes.length} {changes.length === 1 ? "file" : "files"}</span>
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded(open => !open)}>
        {expanded ? "Hide changes" : "View changes"}
      </button>
      <button type="button" aria-label="Undo last edit" disabled={busy || disabled} onClick={async () => {
        setError("");
        setBusy(true);
        try { setError(await undo()); }
        catch { setError("Could not check this version. Reopen the project and try again."); }
        finally { setBusy(false); }
      }}><Undo2 size={14} aria-hidden="true" />{busy ? "Checking…" : "Undo"}</button>
    </div>
    {expanded && <div className="edit-excerpts">
      {changes.map(change => <section key={change.path}>
        <strong>{change.status} · {change.path}</strong>
        {change.before && <><small>Before</small><pre>{change.before}</pre></>}
        {change.after && <><small>After</small><pre>{change.after}</pre></>}
      </section>)}
      <p>Excerpts show the changed area. Open Code for the full files.</p>
    </div>}
    {error && <p role="alert">{error}</p>}
  </div>;
}