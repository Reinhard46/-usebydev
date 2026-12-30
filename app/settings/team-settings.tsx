import Link from "next/link";
import type { Project } from "../build/project-data";
import { useProjectStorage } from "../build/project-scope";
import { SharedProjects } from "../build/shared-projects";
import { useAccountSession } from "../auth/client";
import { platformOwnerRole } from "../auth/platform-role";
import "./team-settings.css";

export default function TeamSettings({ projectsReady, onProjectsChange, retry }: {
  projectsReady: boolean; onProjectsChange: (projects: Project[]) => void; retry?: () => void;
}) {
  const store = useProjectStorage();
  const { data, error, isPending } = useAccountSession();
  const user = data?.user;

  return <main className="appearance-page settings-detail-page workspace-settings-page workspace-detail-page team-settings" aria-labelledby="team-settings-title">
    <header className="appearance-heading">
      <h1 id="team-settings-title">Team members</h1>
      <p>Share a website copy with another UseByDev account. Email invitations are unavailable during preview.</p>
    </header>
    <section className="appearance-card">
      <h2>Work on a shared copy</h2>
      <p>Open a website project, review the saved files in Code, then choose Team and Share a copy.
        Your teammate can open it here. Use Submit revision to share your saved changes.</p>
      <div className="workspace-detail-actions">
        <SharedProjects store={store} update={onProjectsChange} disabled={!projectsReady} />
        <a className="secondary" href="/build#build-projects">My projects</a>
      </div>
      {retry && <p role="alert">Couldn’t load projects. <button type="button" className="secondary" onClick={retry}>Retry</button></p>}
    </section>
    <section className="appearance-card">
      <h2>Your account</h2>
      {isPending ? <p role="status">Loading account…</p>
        : error ? <p role="status">Could not load your account.</p>
        : user ? <div className="team-local-profile">
          <div className="workspace-profile-identity">
            <span className="avatar workspace-profile-avatar" aria-hidden="true">{(user.name || user.email).charAt(0).toUpperCase()}</span>
            <div><strong>{user.name || user.email}</strong>{user.name && <small>{user.email}</small>}</div>
          </div>
          {user.platformRole === platformOwnerRole && <span className="team-owner-role">Platform owner</span>}
        </div>
        : <div className="workspace-detail-actions"><Link className="secondary" href="/login?next=/settings/team">Sign in</Link></div>}
    </section>
  </main>;
}
