import { memo, useEffect, useState } from "react";
import ProjectPreview from "../projects/[id]/project-preview";
import { siteContent } from "../projects/site-content";
import { parseWebsiteFiles, sameWebsiteFiles, type WebsiteFile } from "../projects/website-code-data";
import { loadWebsiteAssets } from "../projects/website-frame-assets";
import { isPlan } from "./project-backup";
import type { Project } from "./project-data";
import "./project-thumbnail.css";

type CodeProps = { files: WebsiteFile[] };

const SavedPage = memo(function SavedPage({ files }: CodeProps) {
  const [page, setPage] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function prepare() {
      const valid = parseWebsiteFiles(files);
      if (!valid) return "";
      const [{ websiteFrameDocument }, assets] = await Promise.all([
        import("../projects/website-frame-document"),
        loadWebsiteAssets(valid, signal),
      ]);
      if (signal.aborted) return "";
      return websiteFrameDocument(valid, assets, { selectable: false, thumbnail: true });
    }
    // The project cover remains visible for unavailable assets and script-only pages.
    prepare().catch(() => "").then(html => { if (!signal.aborted) setPage(html); });
    return () => controller.abort();
  }, [files]);

  if (page === undefined) return <div className="project-thumb-loading" />;
  return page ? <iframe title="Saved page thumbnail" sandbox="" tabIndex={-1} loading="lazy"
    referrerPolicy="no-referrer" srcDoc={page} onLoad={event => { event.currentTarget.dataset.ready = "true"; }} /> : null;
}, (prev, next) => sameWebsiteFiles(prev.files, next.files));

export default function ProjectThumbnail({ project }: { project: Project }) {
  const saved = project.workspace?.plan;
  const plan = saved && isPlan(saved) ? saved : { brief: project.prompt, sections: [] };
  return <div className="thumbnail" aria-hidden="true" inert>
    <div className="project-thumbnail-page">
      {Array.isArray(project.websiteCode) && <SavedPage files={project.websiteCode} />}
      <ProjectPreview site={siteContent(project.name, plan)} thumbnail />
    </div>
  </div>;
}
