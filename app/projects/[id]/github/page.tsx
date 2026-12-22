import { githubActor } from "../../../github/access";
import { githubConfig } from "../../../github/configuration";
import { ArrowRightLeft, ExternalLink } from "lucide-react";
import { cookies, headers } from "next/headers";
import Image from "next/image";
import { notFound } from "next/navigation";
import { githubConnectPath, githubSession, pickerPath, sessionCookieName, validProjectId } from "../../../github/connection";
import { GitHubMark } from "../../../github/mark";
import { repositoriesForUser } from "../../../github/repositories";
import "../../../settings/settings-detail.css";
import RepositoryPicker from "./repository-picker";
import "./github-picker.css";

export const metadata = { title: "Connect GitHub · usebydev.com", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ result?: string; installation?: string; page?: string }>;
};

export default async function GitHubPickerPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!validProjectId(id)) notFound();
  const query = await searchParams;
  const config = await githubConfig();
  const store = config ? await cookies() : undefined;
  const actor = config ? await githubActor(await headers()) : undefined;
  const token = config ? githubSession(config, store?.get(sessionCookieName(config))?.value, actor?.session) : undefined;
  const pageNumber = typeof query.page === "string" && /^[1-9]\d{0,5}$/.test(query.page) ? Number(query.page) : 1;
  const list = token ? await repositoriesForUser(token, query.installation, pageNumber) : undefined;
  const path = pickerPath(id);
  const authorize = githubConnectPath(id, true);
  const installationHref = config ? `https://github.com/apps/${config.slug}/installations/new` : "";
  const chooseRepositories = <a className="secondary" href={installationHref} rel="noreferrer">
    Select repositories on GitHub<ExternalLink size={15} aria-hidden="true" />
  </a>;

  return <main className="github-picker">
    <div className="github-picker-content">
      <header className="github-picker-heading">
        <div className="github-picker-marks" aria-hidden="true">
          <GitHubMark size={42} />
          <ArrowRightLeft size={19} />
          <Image src="/favicon.svg" alt="" width={54} height={54} loading="eager" />
        </div>
        <h1>{list?.state === "ready" ? "Choose a GitHub repository" : "Connect GitHub to Usebydev"}</h1>
        {list?.state === "ready" && <p>Link one of your authorized repositories to this project.</p>}
      </header>
      <section className="github-picker-card github-picker-actions" aria-label="GitHub connection">
        {!config ? <>
            <h2>GitHub connection awaiting setup</h2>
            <p>You can link a repository by URL in the project’s GitHub panel.</p>
          </>
          : !list || list.state === "expired" ? <>
            <p>{query.result === "cancelled" ? "GitHub authorization was cancelled." : query.result === "failed"
              ? "GitHub couldn’t complete the connection. Try again." : list?.state === "expired"
                ? "Your GitHub session expired. Connect again to browse repositories." : "Choose your account on GitHub to continue."}</p>
            <a className="secondary github-picker-primary" href={authorize}>Continue to GitHub<ExternalLink size={15} aria-hidden="true" /></a>
          </> : list.state === "install" ? <>
            <p>On GitHub, install Usebydev and choose <strong>Only select repositories</strong>. Then return here to refresh the list.</p>
            {chooseRepositories}
            <a className="secondary" href={path}>Refresh repositories</a>
            <a className="secondary" href={authorize}>Switch GitHub account</a>
          </> : list.state === "error" ? <>
            <p>Usebydev couldn’t load your repositories from GitHub.</p>
            <a className="secondary" href={path}>Try again</a>
            <a className="secondary" href={authorize}>Connect again</a>
          </> : list.state === "ready" && <>
            {query.result && <p role="status">Account change was incomplete. Your current GitHub connection is still available.</p>}
            {list.installations.length > 1 && <nav className="github-installations" aria-label="GitHub accounts">
              {list.installations.map(({ id: installationId, name }) => <a key={installationId} className="secondary"
                aria-current={installationId === list.installation.id ? "page" : undefined}
                href={`${path}?installation=${installationId}`}>{name}</a>)}
            </nav>}
            <RepositoryPicker projectId={id} repositories={list.repositories} />
            {(pageNumber > 1 || list.more) && <nav className="github-installations" aria-label="Repository pages">
              {pageNumber > 1 && <a className="secondary" href={`${path}?installation=${list.installation.id}&page=${pageNumber - 1}`}>Previous page</a>}
              {list.more && <a className="secondary" href={`${path}?installation=${list.installation.id}&page=${pageNumber + 1}`}>Next page</a>}
            </nav>}
            <div className="github-installations">
              {chooseRepositories}
              <a className="secondary" href={authorize}>Switch GitHub account</a>
            </div>
          </>}
      </section>
    </div>
  </main>;
}
