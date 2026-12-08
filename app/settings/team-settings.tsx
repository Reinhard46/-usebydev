import Link from "next/link";
import { useAccountSession } from "../auth/client";
import { platformOwnerRole } from "../auth/platform-role";
import "./team-settings.css";

export default function TeamSettings() {
  const { data, error, isPending } = useAccountSession();
  const user = data?.user;

  return <main className="appearance-page settings-detail-page workspace-settings-page workspace-detail-page team-settings" aria-labelledby="team-settings-title">
    <header className="appearance-heading">
      <h1 id="team-settings-title">Team members</h1>
      <p>Shared project access and team invitations are currently unavailable.</p>
    </header>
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
