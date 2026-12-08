import DeploymentTargetSetting from "./deployment-target";
import "../settings-detail.css";

export default function DeploymentSettings() {
  return <main className="appearance-page settings-detail-page" aria-labelledby="deployment-title">
    <header className="appearance-heading">
      <h1 id="deployment-title">Deployment</h1>
      <p>Choose a preferred deployment target for new website builds. Live deployment requires setting up hosting for the project.</p>
    </header>
    <section className="appearance-card" aria-labelledby="deployment-target-title">
      <h2 id="deployment-target-title">Default deployment target</h2>
      <p id="deployment-target-description">New website build plans use this preference. Publishing a preview is available in the project builder.</p>
      <DeploymentTargetSetting />
    </section>
    <section className="appearance-card" aria-labelledby="mobile-credentials-title">
      <h2 id="mobile-credentials-title">Mobile release credentials</h2>
      <p>Configure Apple Developer or Google Play signing in your native build tools before submitting a mobile release.</p>
    </section>
  </main>;
}
