import { Plus } from "lucide-react";
import { GitHubMark } from "../../projects/[id]/project-tools";
import VeldronDBMark from "./veldrondb-mark";
import "../settings-detail.css";
import "./connectors-settings.css";

const connectors = [
  {
    id: "database",
    name: "VeldronDB",
    description: "View the project's database connection status. Using VeldronDB requires a configured database connection.",
    icon: <VeldronDBMark size={26} />,
  },
  {
    id: "repository",
    name: "GitHub",
    description: "Link a repository you own to the project. Syncing code requires GitHub account authorization.",
    icon: <GitHubMark size={26} aria-hidden="true" />,
  },
] as const;

export type ProjectConnector = (typeof connectors)[number]["id"];

export default function ConnectorsSettings({ onOpenConnector }: { onOpenConnector?: (connector: ProjectConnector) => void }) {
  return <main className="appearance-page settings-detail-page connectors-settings" aria-labelledby="connectors-title">
    <header className="appearance-heading">
      <h1 id="connectors-title">Connectors</h1>
      <p>See the GitHub and VeldronDB options for your project. You can also choose external APIs and connect them in your app.</p>
    </header>
    <section className="appearance-card connectors-api-card" aria-labelledby="connectors-api-title">
      <h2 id="connectors-api-title">You choose which services to connect</h2>
      <p>Choose the database and APIs your app needs. For an external API, name the provider, describe what it should do, and include a link to its documentation in your project brief.</p>
      <p>Keep private API keys in your app’s server configuration.</p>
    </section>
    {!onOpenConnector && <p className="connectors-project-note">Open a project to manage its connectors.</p>}
    <div className="connectors-grid">
      {connectors.map(({ id, name, description, icon }) => <section key={id} className="appearance-card connector-card" aria-labelledby={`connector-${id}-title`}>
        <div className="connector-card-header">
          {icon}
          <h2 id={`connector-${id}-title`}>{name}</h2>
          {onOpenConnector && <button type="button" className="icon-button connector-card-action" aria-label={`Open ${name} settings`} aria-haspopup="dialog"
            onClick={() => onOpenConnector(id)}><Plus size={16} aria-hidden="true" /></button>}
        </div>
        <p>{description}</p>
      </section>)}
    </div>
  </main>;
}
