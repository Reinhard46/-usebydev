"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useProjectStorage } from "../../../build/project-scope";
import type { WorkspaceProject } from "../../../build/project-data";
import { ensureProjectWorkspace } from "../../../build/project-workspace";
import ProjectPreview from "../project-preview";
import WebsiteFrame from "../../website-frame";
import { siteContent } from "../../site-content";
import { websiteFavicon } from "../../website-favicon";
import "../project.css";

export default function WebsitePreviewPage() {
  const { loadProjects, projectStorageKey } = useProjectStorage();
  const { id } = useParams<{ id: string }>();
  const [result, setResult] = useState<{ id: string; project?: WorkspaceProject }>();
  const project = result?.id === id ? result.project : undefined;

  useEffect(() => {
    const { projects } = loadProjects();
    const project = projects.find((entry) => entry.id === id);
    setResult({ id, project: project && ensureProjectWorkspace(project, undefined, undefined, projectStorageKey) });
    document.title = project ? `${project.name} · Website preview` : "Website preview · usebydev.com";
  }, [id]);

  if (!project) {
    return <main className="project-missing">
      <h1>{result?.id === id ? "Preview unavailable" : "Opening preview…"}</h1>
      {result?.id === id && <>
        <p>Open this project preview in the browser where you saved it.</p>
        <Link href="/build" className="secondary">Back to Build</Link>
      </>}
    </main>;
  }

  if (project.awaitingBuild && !project.websiteCode) {
    return <main>
      <h1>Preview pending</h1>
      <Link href={"/projects/" + encodeURIComponent(id)}>View build status</Link>
    </main>;
  }
  const favicon = websiteFavicon(project.favicon);
  return <>
    {favicon && <link rel="icon" type="image/png" href={favicon} />}
    <main className="standalone-project-preview">
      {project.websiteCode ? <WebsiteFrame files={project.websiteCode} preventOverscroll />
        : <ProjectPreview site={siteContent(project.name, project.workspace.plan)} standalone />}
    </main>
  </>;
}
