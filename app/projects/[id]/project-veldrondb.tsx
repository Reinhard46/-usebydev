import { ArrowDownToLine, ArrowUpRight, ChevronDown } from "lucide-react";
import { downloadJson } from "../../build/project-data";
import type { Project, ProjectWorkspace } from "../../build/project-data";
import VeldronDBMark from "../../settings/connectors/veldrondb-mark";

const workspaceUrl = "https://www.veldrondb.com/#/signin";
const signupUrl = "https://www.veldrondb.com/#/signup";

export default function ProjectVeldronDB({ project, storageWarning }: {
  project: Project & { workspace: ProjectWorkspace };
  storageWarning: string;
}) {
  return <div className="veldrondb-panel">
    <div className="veldrondb-intro">
      <VeldronDBMark size={50} />
      <h3>Connect VeldronDB to your project</h3>
      <p>Add persistent database storage with REST and realtime APIs for your app.</p>
    </div>
    <div className="veldrondb-connection-options">
      <details className="veldrondb-setup" name="veldrondb-connection">
        <summary>Set up VeldronDB connection<ChevronDown size={15} aria-hidden="true" /></summary>
        <div className="veldrondb-details">
          <p>Open your VeldronDB workspace to create a database and get its connection details. A live VeldronDB connection has yet to be configured for this project.</p>
          <a className="secondary" href={workspaceUrl} rel="noreferrer">Open VeldronDB workspace<ArrowUpRight size={15} aria-hidden="true" /></a>
        </div>
      </details>
      <details name="veldrondb-connection">
        <summary>I already have a VeldronDB key<ChevronDown size={15} aria-hidden="true" /></summary>
        <div className="veldrondb-details">
          <p>Store your key in your app host’s server-side secrets. This project’s workspace data is saved in your browser.</p>
          <a className="secondary" href={workspaceUrl} rel="noreferrer">View your VeldronDB workspace<ArrowUpRight size={15} aria-hidden="true" /></a>
        </div>
      </details>
    </div>
    <div className="veldrondb-account">
      <span className="veldrondb-divider">or</span>
      <a className="veldrondb-signup" href={signupUrl} rel="noreferrer">
        Don’t have an account? Create VeldronDB account<ArrowUpRight size={16} aria-hidden="true" />
      </a>
    </div>
    <details className="veldrondb-project-data">
      <summary>Project data<ChevronDown size={14} aria-hidden="true" /></summary>
      <div className="veldrondb-details">
        <dl className="project-panel-list">
          <div><dt>Storage</dt><dd>{storageWarning || "Saved in this browser"}</dd></div>
          <div><dt>Chat turns</dt><dd>{project.workspace.turns.length}</dd></div>
          <div><dt>Restore points</dt><dd>{project.checkpoints?.length ?? 0}</dd></div>
          <div><dt>Knowledge notes</dt><dd>{project.knowledge?.notes.length ?? 0}</dd></div>
        </dl>
        <button type="button" className="secondary" onClick={() => downloadJson(project, "usebydev-project-data.json")}>
          <ArrowDownToLine size={15} aria-hidden="true" />Export project data
        </button>
      </div>
    </details>
  </div>;
}
