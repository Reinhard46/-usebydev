import { Check, ChevronDown, CircleCheck, CircleAlert, Columns2, History, RotateCw } from "lucide-react";
import { BuildTimer } from "../../build/chat-work";
import { duration } from "../../build/build-time";
import { previewWidths, type PreviewReport, type Verification } from "../preview-layout";

export function previewState(current: PreviewReport | undefined, audit: Verification | undefined,
  ready: boolean, failed: boolean) {
  const layouts = audit?.checks;
  const reports = [...(current ? [current] : []), ...(layouts ? [layouts.mobile, layouts.desktop] : [])];
  // Count a shared issue once across widths. The live frame also covers intermediate sizes.
  const count = (key: keyof PreviewReport) => Math.max(0, ...reports.map(item => item[key]));
  const report = reports.length ? {
    images: count("images"), buttons: count("buttons"), links: count("links"), overflow: count("overflow"),
    pending: layouts ? Math.max(layouts.mobile.pending, layouts.desktop.pending) : count("pending"),
  } : undefined;
  const warning = !!report && !!(report.images || report.buttons || report.links || report.overflow);
  const waiting = !failed && (!ready || !report || !!report.pending || (!!audit && !layouts));
  const label = failed ? "Preview couldn’t load" : waiting ? audit?.retry ? "Retrying the preview" : "Checking the preview"
    : warning ? "Preview needs attention" : "Preview ready";
  return { report, layouts, warning, waiting, failed, label, recovery: audit?.retry };
}

type State = ReturnType<typeof previewState>;

export function PreviewStrip({ state, building, compare, stop, initial }: {
  initial?: string;
  state: State; building: boolean; compare?: () => void; stop: () => void;
}) {
  const { failed, warning, waiting, label } = state;
  const Icon = initial || building || waiting ? History : failed || warning ? CircleAlert : CircleCheck;
  return <div className="preview-strip" data-level={initial || building || waiting ? "busy" : failed || warning ? "issue" : "ready"}>
    <span role="status"><Icon size={16} aria-hidden="true" />
      {initial ?? (building && !failed ? warning || waiting ? "Showing current preview" : "Showing last working version" :
        failed || waiting || warning ? label : "Latest preview")}
    </span>
    {!initial && (building ? <button type="button" onClick={stop}>Stop build</button> :
      compare && <button type="button" aria-haspopup="dialog" onClick={compare}>
        <Columns2 size={14} aria-hidden="true" />Compare
      </button>)}
  </div>;
}

export function PreviewChecks({ state, ms, timing, changedFiles, retry, onFix }: {
  state: State; ms?: number; timing?: { start?: number; elapsedMs?: number }; changedFiles?: string[];
  retry?: () => void; onFix?: (prompt: string) => void;
}) {
  const { report, layouts, warning, waiting, failed, label, recovery } = state;
  const start = timing?.start;
  const time = ms !== undefined && Number.isFinite(ms) && ms >= 0 ? ms + (timing?.elapsedMs ?? 0) : undefined;
  if (failed || waiting || !report) return <div className="build-report preview-progress">
    <div className="check-title" role="status">
      {failed ? <CircleAlert size={17} aria-hidden="true" /> : <span className="step-icon" aria-hidden="true" />}
      {label}
      {!failed && start !== undefined && <BuildTimer timing={{ startedAt: start - (ms ?? 0) }} />}
    </div>
    {!failed && start !== undefined && <ol className="build-timeline" aria-label="Preview progress">
      <li><span className="step-icon" aria-hidden="true"><Check size={12} /></span>
        {changedFiles?.length ? "Updated " + changedFiles.length + (changedFiles.length === 1 ? " file" : " files") : "Project files prepared"}
      </li>
      <li aria-current="step"><span className="step-icon" aria-hidden="true" />
        {layouts ? "Opening the updated preview" : "Checking images and layouts on mobile and desktop"}
      </li>
    </ol>}
    {failed ? <p>Your files are still here. {retry &&
      <button type="button" className="progress-link" onClick={retry}>Retry preview</button>}</p> :
      recovery && <p><RotateCw size={13} aria-hidden="true" /> {recovery === "image" ? "An image didn’t load." : "The preview didn’t load."} Retrying automatically.</p>}
  </div>;

  const { images, links, buttons, overflow } = report;
  const layoutRows = layouts ? (["mobile", "desktop"] as const).map(key => {
    const name = key === "mobile" ? "Mobile" : "Desktop";
    const width = previewWidths[key];
    return { title: `${name} layout fits at ${width} px`,
      issue: layouts[key].overflow ? `${name} content is too wide at ${width} px` : "" };
  }) : [];
  const checks = [
    { title: recovery === "image" ? "Images loaded after one retry" : "Image check passed",
      issue: images ? images + (images === 1 ? " image failed to load" : " images failed to load") : "" },
    ...layoutRows,
    ...(!layouts || overflow && !layoutRows.some(item => item.issue)
      ? [{ title: "Content fits this width", issue: overflow ? "Content is too wide in this preview" : "" }] : []),
    { title: "Section links checked", issue: links ? links + (links === 1 ? " missing link target" : " missing link targets") : "" },
    { title: "Button labels checked", issue: buttons ? buttons + (buttons === 1 ? " unnamed button" : " unnamed buttons") : "" },
  ];
  const issues = checks.filter(check => check.issue);
  return <details key={warning ? "issues" : "ready"} className="build-report preview-progress" open={warning} data-warning={warning}>
    <summary className="check-title">
      {warning ? <CircleAlert size={17} aria-hidden="true" /> : <span className="step-icon" aria-hidden="true"><Check size={12} /></span>}
      <span role="status">{label}</span>
      {time !== undefined && <span className="talk-time" title={timing?.elapsedMs !== undefined ? "Time to preview" : "Generation time"}>{time < 1000 ? "<1s" : duration(time)}</span>}
      <ChevronDown size={14} aria-hidden="true" />
    </summary>
    <ul className="build-timeline">
      {checks.map(({title, issue}) => <li key={title} data-pass={!issue}>
        <span className="step-icon" aria-hidden="true">{issue ? "!" : <Check size={12} />}</span>{issue || title}
      </li>)}
    </ul>
    {!!images && retry && <button className="progress-link" type="button" onClick={retry}>Retry preview</button>}
    {issues.length > 0 && onFix && <button className="progress-link" type="button" onClick={() =>
      onFix("Fix these preview issues and preserve the rest of the page. " + issues.map(check => check.issue).join(". ") + ".")
    }>Add fixes to chat</button>}
    <p>{recovery === "load" && "Preview loaded after one retry. "}Try the main actions before publishing.</p>
  </details>;
}
