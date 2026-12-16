import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { GitHubRepositoryList } from "../github/repositories";
import AppSelect from "../ui/app-select";

type RepositoryResponse = GitHubRepositoryList & { installationUrl?: string };

export default function SourceControlRepositoryPicker({ projectId, value, selectedAccount, onChange, onAccountChange, result, disabled }: {
  projectId: string;
  value: string;
  selectedAccount?: string;
  onChange: (url: string, account: string) => void;
  result?: string;
  disabled: boolean;
  onAccountChange: () => void;
}) {
  const [query, setQuery] = useState({ page: 1, installation: selectedAccount ?? "" });
  const [response, setResponse] = useState<RepositoryResponse>();

  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const region = useRef<HTMLElement>(null);
  const focusAfter = useRef(false);
  const [lastPage, setLastPage] = useState(1);
  const ready = response?.state === "ready" ? response : undefined;

  // Reopening can return another installation if access changed while the list was closed.
  useLayoutEffect(() => {
    if (!busy && !failed && ready && selectedAccount && selectedAccount !== String(ready.installation.id)) {
      onAccountChange();
    }
  }, [busy, failed, ready, selectedAccount, onAccountChange]);

  useLayoutEffect(() => {
    if (busy || !focusAfter.current) return;
    focusAfter.current = false;
    const panel = region.current;
    if (!panel || (document.activeElement !== document.body && document.activeElement !== panel)) return;
    (panel.querySelector<HTMLElement>(failed ? ".picker-retry" : '[aria-label="GitHub repository"]') ?? panel)
      .focus({ preventScroll: true });
  }, [busy, failed]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(query.page), installation: query.installation });

    async function load() {
      try {
        const request = await fetch(`/api/github/repositories?${params}`, { signal: controller.signal, cache: "no-store" });
        if (!request.ok) throw new Error("GitHub repository request failed.");
        const data: RepositoryResponse = await request.json();
        if (controller.signal.aborted) return;
        if (data.state === "error") throw new Error("Unavailable");
        setLastPage(query.page);
        setResponse(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [query]);

  function browse(page: number, installation: string) {
    if (busy || disabled) return;
    if (ready && String(ready.installation.id) !== installation) onAccountChange();
    focusAfter.current = true;
    region.current?.focus({ preventScroll: true });
    setBusy(true);
    setFailed(false);
    setQuery({ page, installation });
  }

  const connect = `/api/github/connect?${new URLSearchParams({ project: projectId, source: "source-control", choose: "1" })}`;
  const install = response?.installationUrl;
  const authorizationMessage = result === "cancelled" ? "GitHub authorization was cancelled."
    : result === "failed" ? "GitHub couldn’t complete authorization." : undefined;

  const locked = disabled || busy || failed;
  return <section className="repository-picker" ref={region} tabIndex={-1} aria-busy={busy}
    onMouseDown={event => {
      // Keep focus in the dialog until a touch-generated option click completes.
      if ((event.target as Element).closest('[role="option"]')) event.preventDefault();
    }} aria-label="GitHub repositories">
    {authorizationMessage && <p role="status">{authorizationMessage}</p>}
    <div className="picker-progress">
      {busy && <span role="status">Loading GitHub repositories…</span>}
      {failed && <>
        <span role="alert">Couldn’t load repositories.</span>
        <button type="button" className="secondary picker-retry" disabled={disabled} onClick={() => browse(query.page, query.installation)}>Try again</button>
      </>}
    </div>
    {!response ? null : response.state === "ready" ? <>
        {response.installations.length > 1 && <AppSelect disabled={locked} label="GitHub account" value={String(response.installation.id)}
          options={response.installations.map(({ id, name }) => ({ value: String(id), label: name }))}
          onChange={(installation) => browse(1, installation)} />}
        {response.repositories.length ? <AppSelect disabled={locked} label="GitHub repository" value={value}
          onChange={url => onChange(url, String(response.installation.id))}
          options={response.repositories.map(({ url, name }) => ({ value: url, label: name }))} />
          : <p role="status">No repositories on this page.</p>}
        {(lastPage > 1 || response.more) && <nav className="repository-picker-actions" aria-label="GitHub repository pages">
          <button type="button" className="secondary" disabled={locked || lastPage === 1} onClick={() => browse(query.page - 1, String(response.installation.id))}>Previous</button>
          <span aria-live="polite">Page {lastPage}</span>
          <button type="button" className="secondary" disabled={locked || !response.more} onClick={() => browse(query.page + 1, String(response.installation.id))}>Next</button>
        </nav>}
        <div className="repository-picker-actions">
          {install && <a href={install} className="repository-text-link" rel="noreferrer">Select repositories on GitHub <ExternalLink size={13} aria-hidden="true" /></a>}
          <a href={connect} className="repository-text-link">Switch GitHub account</a>
        </div>
      </> : response.state === "unconfigured" ? <p>GitHub browsing is unavailable. You can enter the repository URL below.</p>
        : response.state === "disconnected" || response.state === "expired" ? <>
          <p>{response.state === "expired" ? "Your GitHub session expired. Connect again to browse repositories." : "Connect to GitHub to browse repositories you’ve authorised."}</p>
          <a href={connect} className="secondary">Continue to GitHub <ExternalLink size={14} aria-hidden="true" /></a>
        </> : response.state === "install" ? <>
          <p>Install Usebydev on GitHub and choose <strong>Only select repositories</strong>. Then return here and refresh the list.</p>
          <div className="repository-picker-actions">
            {install && <a href={install} className="secondary" rel="noreferrer">Select repositories on GitHub <ExternalLink size={14} aria-hidden="true" /></a>}
            <button type="button" disabled={locked} className="secondary" onClick={() => browse(1, "")}>Refresh list</button>
            <a href={connect} className="repository-text-link">Switch GitHub account</a>
          </div>
        </> : null}
  </section>;
}
