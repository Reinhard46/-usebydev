import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { GitHubRepositoryList } from "../github/repositories";
import AppSelect from "../ui/app-select";

type RepositoryResponse = GitHubRepositoryList & { installationUrl?: string };

export default function SourceControlRepositoryPicker({ projectId, value, onChange, result }: {
  projectId: string;
  value: string;
  onChange: (url: string) => void;
  result?: string;
}) {
  const [query, setQuery] = useState({ page: 1, installation: "" });
  const [response, setResponse] = useState<RepositoryResponse>();

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(query.page), installation: query.installation });

    async function load() {
      try {
        const request = await fetch(`/api/github/repositories?${params}`, { signal: controller.signal, cache: "no-store" });
        if (!request.ok) throw new Error("GitHub repository request failed.");
        const data: RepositoryResponse = await request.json();
        if (!controller.signal.aborted) setResponse(data);
      } catch {
        if (!controller.signal.aborted) setResponse({ state: "error" });
      }
    }

    void load();
    return () => controller.abort();
  }, [query]);

  function browse(page: number, installation: string) {
    setResponse(undefined);
    setQuery({ page, installation });
  }

  const connect = `/api/github/connect?${new URLSearchParams({ project: projectId, source: "source-control", choose: "1" })}`;
  const install = response?.installationUrl;
  const authorizationMessage = result === "cancelled" ? "GitHub authorization was cancelled."
    : result === "failed" ? "GitHub couldn’t complete authorization." : undefined;

  return <section className="repository-picker" aria-label="GitHub repositories">
    {authorizationMessage && <p role="status">{authorizationMessage}</p>}
    {!response ? <p role="status">Loading GitHub repositories…</p>
      : response.state === "ready" ? <>
        {response.installations.length > 1 && <AppSelect label="GitHub account" value={String(response.installation.id)}
          options={response.installations.map(({ id, name }) => ({ value: String(id), label: name }))}
          onChange={(installation) => browse(1, installation)} />}
        {response.repositories.length ? <AppSelect label="GitHub repository" value={value} onChange={onChange}
          options={response.repositories.map(({ url, name }) => ({ value: url, label: name }))} />
          : <p role="status">No repositories on this page.</p>}
        {(query.page > 1 || response.more) && <nav className="repository-picker-actions" aria-label="GitHub repository pages">
          <button type="button" className="secondary" disabled={query.page === 1} onClick={() => browse(query.page - 1, String(response.installation.id))}>Previous</button>
          <span aria-live="polite">Page {query.page}</span>
          <button type="button" className="secondary" disabled={!response.more} onClick={() => browse(query.page + 1, String(response.installation.id))}>Next</button>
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
            <button type="button" className="secondary" onClick={() => browse(1, "")}>Refresh list</button>
            <a href={connect} className="repository-text-link">Switch GitHub account</a>
          </div>
        </> : <>
          <p role="alert">Couldn’t load GitHub repositories.</p>
          <button type="button" className="secondary" onClick={() => browse(query.page, query.installation)}>Try again</button>
        </>}
  </section>;
}
