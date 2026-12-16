import type { ProjectStackSelection } from "../stacks/stacks-settings";
import DeploymentTargetSetting from "./deployment-target";
import "../settings-detail.css";
import "./deployment.css";

export default function DeploymentSettings({ project }: { project?: ProjectStackSelection }) {
  return <main className="appearance-page settings-detail-page deployment-page" aria-labelledby="deployment-title">
    <header className="appearance-heading">
      <h1 id="deployment-title">Deployment</h1>
      <p>{project ? "Changes apply to future website plans for this project. Previous plans stay the same."
        : "Choose the default for new website plans in this browser. Each account and guest has a separate setting."}</p>
    </header>
    <section className="appearance-card" aria-labelledby="deployment-target-title">
      <h2 id="deployment-target-title">{project ? "Project deployment target" : "Default deployment target"}</h2>
      <p id="deployment-target-description">This choice guides planning. Set up hosting separately to go live. The platform owner can publish a preview on this server from the project builder.</p>
      <DeploymentTargetSetting key={project?.id} project={project} />
    </section>
    <section className="appearance-card" aria-labelledby="mobile-credentials-title">
      <h2 id="mobile-credentials-title">Mobile release credentials</h2>
      <p>Configure Apple Developer or Google Play signing in your native build tools before submitting a mobile release.</p>
    </section>
  </main>;
}
