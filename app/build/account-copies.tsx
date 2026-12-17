import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { call, failure } from "../studio/client";
import type { Design, Overview } from "../studio/model";
import { Backups, Management } from "../studio/panels";
import { useProjectStorage } from "./project-scope";
import type { Project } from "./project-data";
import "../studio/studio.css";

const Editor = dynamic(() => import("../studio/editor"), {
  loading: () => <p role="status">Opening website…</p>,
});

type Copies = Pick<Overview, "designs" | "backups">;

// Keep any websites saved before the dashboard was retired accessible from Build.
function SavedWebsite({ user, design, refresh }: { user: string; design: Design; refresh: () => void }) {
  const [tool, setTool] = useState<"edit" | "team" | "inbox">();
  const opener = useRef<HTMLButtonElement>(null);
  const [saved, setSaved] = useState(design);
  const current = saved.version > design.version ? saved : design;
  return <div className="st-box">
    <div className="st-row">
      <strong>{current.site.name}</strong>
      <div className="st-actions">
        <button ref={opener} type="button" aria-expanded={tool === "edit"} disabled={tool === "edit"}
          onClick={() => setTool("edit")}>{current.role === "viewer" ? "View site" : "Open editor"}</button>
        {current.live && <a href={"/sites/" + current.id} target="_blank" rel="noreferrer">Live site</a>}
        {current.role === "owner" && tool !== "edit" && <>
          <button type="button" aria-expanded={tool === "inbox"} onClick={() => setTool(tool === "inbox" ? undefined : "inbox")}>Enquiries</button>
          <button type="button" aria-expanded={tool === "team"} onClick={() => setTool(tool === "team" ? undefined : "team")}>Team</button>
        </>}
      </div>
    </div>
    {tool === "edit" && <Editor user={user} initial={current} onSaved={updated => {
      if (updated.id === design.id) setSaved(updated);
      refresh();
    }} onClose={() => {
      setTool(undefined);
      requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
    }}/>}
    {current.role === "owner" && (tool === "inbox" || tool === "team") &&
      <Management key={tool} user={user} site={current} inbox={tool === "inbox"} />}
  </div>;
}

export default function AccountCopies({ user, onProjectsRestored }: {
  user: string;
  onProjectsRestored: (projects: Project[]) => void;
}) {
  const store = useProjectStorage();
  const [copies, setCopies] = useState<Copies>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    try {
      const result = await call<Copies>(user, "accountCopies", {}, controller.signal);
      if (!controller.signal.aborted) {
        setCopies(result);
        setError("");
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(failure(cause));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [user]);
  useEffect(() => {
    void refresh();
    return () => pending.current?.abort();
  }, [refresh]);

  return <div className="st-shell">
    <div className="st-content">
      <div role="status" className="st-notice">
        {loading ? "Checking account backups…" : error}
        {error && <button type="button" disabled={loading} onClick={refresh}>Retry</button>}
      </div>
      {copies && <>
        <Backups user={user} items={copies.backups} refresh={refresh}
          onRestore={() => onProjectsRestored(store.loadProjects().projects)} />
        {copies.designs.length > 0 && <h3>Saved websites</h3>}
        {copies.designs.map(design => <SavedWebsite key={design.id} user={user} design={design} refresh={refresh} />)}
      </>}
    </div>
  </div>;
}
