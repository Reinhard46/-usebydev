"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { GitBranch, ExternalLink } from "lucide-react";
import { useProjectStorage } from "../build/project-scope";
import type { Project } from "../build/project-data";
import { sameWebsiteFiles, type WebsiteFile } from "../projects/website-code-data";
import { sameRepository } from "./repository-url";
import type { Destination } from "./push";
import { websiteVersion } from "../build/ai";
import "./push-control.css";

type Review = { target: Destination; files: WebsiteFile[]; version: string };
type Receipt = { commit: string; version: string };
function readReceipt(key: string): Receipt | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (typeof saved?.commit === "string" && /^[a-f0-9]{40}$/.test(saved.commit) &&
        typeof saved.version === "string" && /^[a-f0-9]{64}$/.test(saved.version)) return saved;
  } catch { /* Browsers may disable local history. */ }
}
type Props = {
  project: Project; repository?: string; blocked: boolean;
  files: (signal: AbortSignal) => Promise<WebsiteFile[]>;
};

export default function PushControl({ project, repository, blocked, files }: Props) {
  const { loadProjects, userId } = useProjectStorage();
  const receiptKey = JSON.stringify(["build-push", userId, project.id, repository]);
  const [last, setLast] = useState<Receipt>();
  const [review, setReview] = useState<Review>();
  const [notice, setNotice] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [acknowledged, setAcknowledged] = useState<Review>();
  const changedRemotely = !!review && (last ? last.commit !== review.target.head : !!review.target.head);
  const active = useRef<AbortController | null>(null);
  const picker = "/projects/" + encodeURIComponent(project.id) + "/github";
  useLayoutEffect(() => {
    setLast(userId && repository ? readReceipt(receiptKey) : undefined);
  }, [receiptKey, repository, userId]);
  useLayoutEffect(() => {
    setReview(undefined);
    setNotice("");
    setLink("");
    setBusy(false);
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, [project.id, project.websiteCode, project.favicon, repository, userId, blocked]);

  function current() {
    const saved = loadProjects().projects.find(item => item.id === project.id);
    return saved && !saved.trashed && sameRepository(saved.repository, repository) && !saved.awaitingBuild &&
      sameWebsiteFiles(saved.websiteCode, project.websiteCode) && saved.favicon === project.favicon &&
      (saved.websiteCode || (saved.prompt === project.prompt && JSON.stringify(saved.workspace) === JSON.stringify(project.workspace)));
  }

  async function run(confirmed?: Review) {
    if (!userId || !repository || blocked || active.current) return;
    if (confirmed && (confirmed !== review || (changedRemotely && confirmed !== acknowledged))) return;
    const controller = new AbortController();
    active.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(50_000)]);
    setBusy(true);
    setLink("");
    setNotice(confirmed ? "Pushing files to GitHub…" : "Checking the repository…");
    try {
      const bundle = confirmed?.files ?? await files(signal);
      const version = confirmed?.version ?? await websiteVersion(bundle);
      signal.throwIfAborted();
      if (!current()) {
        setReview(undefined);
        setNotice("The project changed. Reopen it to review the latest saved files.");
        return;
      }
      const response = await fetch("/api/github/push", {
        method: "POST", signal, cache: "no-store", redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: confirmed ? "push" : "review", repository, project: project.id,
          user: userId, target: confirmed?.target, files: confirmed?.files }),
      });
      const result = await response.json();
      signal.throwIfAborted();
      if (!current()) {
        setReview(undefined);
        setNotice(confirmed ? "The project changed during the push. Check GitHub before retrying." :
          "Files or repository changed. Review the latest version again.");
        return;
      }
      if (!response.ok) {
        setReview(undefined);
        setNotice(result.error || "Check your GitHub access and try again.");
      } else if (confirmed) {
        setReview(undefined);
        setNotice(result.changed ? "Files pushed. GitHub branch verified." : "Your files are up to date. Branch verified.");
        setLink(result.url);
        if (typeof result.commit === "string" && /^[0-9a-f]{40}$/.test(result.commit)) {
          const receipt = { commit: result.commit, version };
          setLast(receipt);
          try { localStorage.setItem(receiptKey, JSON.stringify(receipt)); } catch { /* optional */ }
        }
      } else {
        setReview({target: result.target, files: bundle, version});
        setNotice("");
      }
    } catch {
      if (!controller.signal.aborted) {
        setReview(undefined);
        setNotice(confirmed ? "Check the GitHub branch before retrying." : "Couldn't review your project. Try again.");
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return <div className="gh-push">
    <div className="gh-push-row">
      {blocked || busy ? <button className="secondary" disabled>Connect GitHub</button> :
        <a className="secondary" href={picker} target="_blank" rel="noreferrer">Connect GitHub <ExternalLink size={14}/></a>}
      {repository && !review && <button className="secondary" type="button" disabled={busy || blocked || !userId}
        onClick={() => void run()}><GitBranch size={15}/>Push latest files</button>}
    </div>
    {last && <p className="gh-last">Last confirmed on this device · <a href={repository + "/commit/" + last.commit}
      target="_blank" rel="noopener noreferrer">View commit {last.commit.slice(0, 7)}</a></p>}
    {review && <div className="gh-push-review">
      <strong>{review.target.name} · {review.target.private ? "Private" : "Public"}</strong>
      {changedRemotely && <>
        <p role="alert">Check the existing branch before replacing matching files.</p>
        <label><input type="checkbox" checked={acknowledged === review} disabled={busy}
          onChange={event=>setAcknowledged(event.target.checked ? review : undefined)}/> I reviewed the branch changes</label>
      </>}
      {last && last.commit === review.target.head && last.version === review.version &&
        <p>This bundle matches your last confirmed push.</p>}
      {review.target.head && <p><a href={repository + "/commit/" + review.target.head} target="_blank"
        rel="noopener noreferrer">Review current commit</a></p>}
      <p>Branch <code>{review.target.branch}</code></p>
      {review.target.initial && <p>This empty repository needs a README on its default branch. UseByDev will create it first.</p>}
      <p>Matching files on this branch will be updated. Other files stay in place. Check for private data before pushing.</p>
      <ul>{review.files.map(file => <li key={file.path}>{file.path}</li>)}</ul>
      <div className="gh-push-row">
        <button type="button" className="secondary" disabled={busy || (changedRemotely && acknowledged !== review)} onClick={() => void run(review)}>Confirm push</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => setReview(undefined)}>Cancel</button>
      </div>
    </div>}
    <div className="gh-push-notice" role="status">
      {notice || (!userId ? "Sign in to push files." : blocked ? "Save changes before connecting." :
        repository ? "Review the files and branch before pushing." : "Choose a repository on GitHub or paste its URL below.")}
      {link && <> <a href={link} target="_blank" rel="noreferrer">View branch</a></>}
    </div>
  </div>;
}
