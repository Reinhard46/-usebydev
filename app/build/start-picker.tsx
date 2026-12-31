import { useState } from "react";
import { Copy, LayoutGrid, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { useProjectStorage } from "./project-scope";
import { starters } from "./starters";
import { briefLimit } from "./brief-text";
import { BenchDialog } from "./bench-dialog";
import type { Project } from "./project-data";

const TemplateArt = dynamic(() => import("../home/showcase").then((module) => module.TemplateArt), {
  loading: () => <span role="status">Loading preview…</span>,
});

export default function StartPicker({
  choose,
  projects,
  close,
  blank,
  demo,
  useText,
  copied,
}: {
  choose: "New project" | "Templates";
  projects: Project[];
  close: () => void;
  blank: () => void;
  demo?: () => void;
  useText: (text: string) => string;
  copied: (next: Project[]) => void;
}) {
  const store = useProjectStorage();
  const [page, show] = useState<"New project" | "Templates" | "Duplicate project">(choose);
  const [query, find] = useState("");
  const [index, pick] = useState(0);
  const [edits, change] = useState<Record<number, string>>({});
  const [error, note] = useState("");
  const matches = (value: string) => value.toLowerCase().includes(query.trim().toLowerCase());
  const results = starters
    .map(([label, , idea], i) => ({ i, label, idea }))
    .filter((t) => matches(t.label + " " + t.idea));
  const selected = results.find((t) => t.i === index) ?? results[0];
  const text = selected ? (edits[selected.i] ?? selected.idea) : "";
  const copies = projects.filter((p) => matches(p.name));
  function duplicate(project: Project) {
    try {
      copied(store.manageProject(project, "copy", project.name.slice(0, 113) + " (copy)"));
    } catch {
      note("Could not copy. Check storage and reopen your project.");
    }
  }
  return (
    <BenchDialog key={page} title={page} close={close} small={page !== "Templates"}>
      {page === "New project" ? (
        <div className="start-choices">
          <p>Your current brief stays in Draft history when you start a new project.</p>
          <button onClick={blank}>
            <Plus size={18} />
            Start from scratch
          </button>
          <button onClick={() => show("Templates")}>
            <LayoutGrid size={18} />
            Start with a template
          </button>
          <button disabled={!projects.length} onClick={() => show("Duplicate project")}>
            <Copy size={18} />
            Duplicate a project
          </button>
          {demo && <button type="button" onClick={demo}>
            <LayoutGrid size={18} />
            Create cleaning demo
          </button>}
        </div>
      ) : (
        <>
          <input
            data-initial
            type="search"
            aria-label={page === "Templates" ? "Search templates" : "Find a project to duplicate"}
            placeholder={
              page === "Templates" ? "Search templates by category or feature" : "Find a project to duplicate"
            }
            value={query}
            onChange={(e) => {
              find(e.target.value);
              note("");
            }}
          />
          {page === "Templates" ? (
            selected ? (
              <>
                <div className="bench-actions template-choices">
                  {results.map((t) => (
                    <button
                      key={t.i}
                      onClick={() => {
                        pick(t.i);
                        note("");
                      }}
                      aria-pressed={t.i === selected.i}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="template-work">
                  <div className="template-sample">
                    <TemplateArt name={selected.label} />
                  </div>
                  <label>
                    Customise your {selected.label.toLowerCase()} brief
                    <textarea
                      rows={6}
                      value={text}
                      maxLength={briefLimit}
                      onChange={(e) => {
                        change({ ...edits, [selected.i]: e.target.value });
                        note("");
                      }}
                    />
                  </label>
                </div>
                <p>
                  {choose === "New project"
                    ? "Start a new brief with this example. You can edit it before building."
                    : "Add this example to your current brief. You can edit it before building."}
                </p>
                <button
                  className="primary-tool"
                  disabled={!text.trim()}
                  onClick={() => note(useText(text.trim()))}
                >
                  Use template
                </button>
              </>
            ) : (
              <p>No matching templates.</p>
            )
          ) : (
            <div className="start-choices">
              <p>
                {copies.length
                  ? "Creates a separate draft without the original publishing, sharing or GitHub links."
                  : "No matching projects."}
              </p>
              {copies.map((p) => (
                <button key={p.id} onClick={() => duplicate(p)}>
                  <Copy size={16} />
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <p role="status">{error}</p>
    </BenchDialog>
  );
}
