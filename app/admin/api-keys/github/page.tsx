import { cookies, headers } from "next/headers";
import { requireOwner } from "../../access";
import AdminShell from "../../admin-shell";
import { keysPath } from "../../destinations";
import { githubConfig } from "../../../github/configuration";
import { githubActor } from "../../../github/access";
import { githubConnectPath, githubSession, sessionCookieName } from "../../../github/connection";
import { repositoriesForUser } from "../../../github/repositories";
import { setupPath } from "../../../github/registration";
import { GitHubMark } from "../../../github/mark";
import Setup from "./setup";
import "../connections.css";

export const metadata = { title: "GitHub setup", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function SetupPage({ searchParams }: { searchParams: Promise<{result?: string}> }) {
  await requireOwner(setupPath);
  const config = await githubConfig();
  const actor = await githubActor(await headers());
  const token = config && githubSession(config, (await cookies()).get(sessionCookieName(config))?.value, actor?.session);
  const list = token && await repositoriesForUser(token, undefined, 1);
  const connected = list && list.state === "ready";
  const incomplete = (await searchParams).result;
  return <AdminShell current="API Keys">
    <main className="ak-page" aria-label="GitHub setup">
      <div className="ak-detail">
        <div className="ak-row ak-top"><a className="ak-btn" href={keysPath}>All providers</a></div>
        <div className="ak-guide" style={{ padding: 20 }}>
          <div className="ak-row"><GitHubMark size={28} /><h1>GitHub</h1></div>
          {config ? <>
            <p role="status">{connected ? "GitHub is connected. Choose a project and link its repository." :
              list && list.state === "install" ? "Choose Only select repositories on GitHub, then return here." :
              "App registered. Install it on selected repositories and authorize your GitHub account."}</p>
            {incomplete && !connected && <p role="alert">Connection incomplete. You can try again below.</p>}
            <div className="ak-row" style={{flexWrap:"wrap"}}>
              {connected && <a className="ak-btn" href="/settings/source-control">Link a project</a>}
              <a className="ak-btn" href={"https://github.com/apps/" + config.slug + "/installations/new"} rel="noreferrer">Select repositories</a>
              <a className="ak-btn" href={githubConnectPath("setup", true)}>{connected ? "Switch GitHub account" : "Authorize GitHub"}</a>
            </div>
          </> : <>
            <p>Create a private GitHub App for your account. UseByDev saves its settings automatically.</p>
            <p>On GitHub, select <strong>Create GitHub App</strong>, then <strong>Only select repositories</strong>. Allow read and write access to files for the repositories you choose.</p>
            <p>Each push requires your confirmation in the project. You can change access on GitHub.</p>
            <Setup incomplete={!!incomplete} />
          </>}
        </div>
      </div>
    </main>
  </AdminShell>;
}
