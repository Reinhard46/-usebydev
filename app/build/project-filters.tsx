import { useState } from "react";
import { Check, Folder, FolderPlus, SlidersHorizontal } from "lucide-react";
import AppSelect from "../ui/app-select";
import { BenchDialog } from "./bench-dialog";
import { status } from "./project-card";
import type { Project } from "./project-data";

const states = ["Draft", "Published", "Unpublished edits", "Build pending"] as const;
export type ListingOptions = { folder: string; sort: string; state: "" | typeof states[number] };

export function statusCounts(projects: Project[], folder: string) {
  const counts = { "": 0, Draft: 0, Published: 0, "Unpublished edits": 0, "Build pending": 0 };
  for (const p of projects) {
    if (folder && p.folder !== folder) continue;
    counts[""]++;
    const label = status(p);
    if (label !== "In Trash") counts[label]++;
  }
  return counts;
}

type Props = {
  options: ListingOptions;
  change: (next: ListingOptions) => void;
  folders: string[];
  candidates: Project[];
  mobile: boolean;
  library: boolean;
  newFolder: () => void;
};

export function ProjectFilters({ options, change, folders, candidates, mobile, library, newFolder }: Props) {
  const [pending, setPending] = useState<ListingOptions>();
  const current = pending ?? options;
  const counts = statusCounts(candidates, current.folder);
  const statuses = (["", ...states] as const).filter(key =>
    key !== "Build pending" || counts[key] || current.state === key);
  const folder = <AppSelect label="Project folder" value={current.folder ? "folder:" + current.folder : ""} withinWorkspace
    options={[
      { value: "", label: "All folders", prefix: <Folder size={15} /> },
      ...folders.map(name => ({ value: "folder:" + name, label: name })),
      ...(library ? [{ value: "create", label: "New folder", prefix: <FolderPlus size={15} /> }] : []),
    ]}
    onChange={value => {
      if (value === "create") {
        setPending(undefined);
        newFolder();
      } else {
        const next = { ...current, folder: value.slice(7) };
        if (pending) setPending(next);
        else change(next);
      }
    }} />;

  if (!library) return folder;
  if (!mobile && !pending) return <>
    <div className="status-choices">
      <AppSelect label="Project status" withinWorkspace value={options.state}
        options={statuses.map(key => ({
          value: key, label: key || "All statuses",
          prefix: <><SlidersHorizontal size={15} /><i data-status={key} /><span>{counts[key]}</span></>,
        }))}
        onChange={state => change({ ...options, state })} />
    </div>
    {folder}
  </>;

  const applied = Number(!!options.folder) + Number(!!options.state);
  const total = counts[current.state];
  return <>
    <button type="button" className="filter-toggle" aria-haspopup="dialog"
      aria-expanded={!!pending} onClick={() => setPending(options)}>
      <SlidersHorizontal size={16} />Filters{applied > 0 && <span>{applied}</span>}
    </button>
    {pending && <BenchDialog title="Filters" small close={() => setPending(undefined)}>
      <div className="filter-sheet">
        <div className="filter-heading">Folder</div>
        {folder}
        <div className="filter-heading">Project status</div>
        <div role="group" aria-label="Project status">
          {statuses.map(key => <button key={key} type="button" aria-pressed={pending.state === key}
            onClick={() => setPending({ ...pending, state: key })}>
            <i data-status={key} />{key || "All statuses"}<span>{counts[key]}</span>
            {pending.state === key && <Check size={16} />}
          </button>)}
        </div>
        <div className="filter-apply">
          <button type="button" onClick={() => setPending({ ...pending, folder: "", state: "" })}>Reset</button>
          <button type="button" className="primary-tool" onClick={() => {
            change(pending);
            setPending(undefined);
          }}>Show {total} {total === 1 ? "project" : "projects"}</button>
        </div>
      </div>
    </BenchDialog>}
  </>;
}
