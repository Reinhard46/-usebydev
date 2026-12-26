import { useMemo, useState } from "react";
import type { WebsiteFile } from "../website-code-data";
import { sameWebsiteFile } from "../website-code-data";
import type { PreviewReport } from "../website-frame";

export function PreviewChecks({ report, failed }: { report?: PreviewReport; failed?: boolean }) {
  if (!report || failed) return <p className="build-report" role="status">{failed
    ? "Preview unavailable. Retry the preview to check your changes."
    : "Waiting for preview checks…"}</p>;
  const { images, pending, links, buttons, overflow } = report;
  const issues = [
    images && images + (images === 1 ? " image failed to load" : " images failed to load"),
    links && links + (links === 1 ? " missing link target" : " missing link targets"),
    buttons && buttons + (buttons === 1 ? " unnamed button" : " unnamed buttons"),
    overflow && "Content extends past the screen",
    pending && pending + (pending === 1 ? " image still loading" : " images still loading"),
  ].filter(Boolean);
  return <details className="build-report" data-warning={!!issues.length}>
    <summary>{issues.length ? "Preview needs attention" : "Preview checks passed"}</summary>
    {issues.length > 0 && <ul>{issues.map(issue => <li key={String(issue)}>{issue}</li>)}</ul>}
    <p>Checks cover loaded images, section links, button labels and horizontal scrolling at this width. Try important actions in the preview before publishing.</p>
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
    <details>
      <summary>Compare files · {changes.length} {changes.length === 1 ? "file" : "files"}</summary>
      {changes.map(change => <section key={change.path}>
        <strong>{change.status} · {change.path}</strong>
        {change.before && <><small>Before</small><pre>{change.before}</pre></>}
        {change.after && <><small>After</small><pre>{change.after}</pre></>}
      </section>)}
      <p>Excerpts show the changed area. Open Code for the full files.</p>
    </details>
    <button type="button" className="talk-preview" disabled={busy || disabled} onClick={async () => {
      setError("");
      setBusy(true);
      try { setError(await undo()); }
      catch { setError("Could not check this version. Reopen the project and try again."); }
      finally { setBusy(false); }
    }}>{busy ? "Checking version…" : "Undo last edit"}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}