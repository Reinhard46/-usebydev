import { CircleAlert, LoaderCircle, RotateCw, Square } from "lucide-react";
import type { DemoTurn } from "../../build/demo-chat";
import "./initial-build.css";

type Props = {
  running: boolean;
  error: string;
  retry: () => void;
  stop: () => void;
};

export function BuildProgress({ running, error, retry, stop }: Props) {
  return <div className="first-build">
    <div className="first-build-content">
      <div className="first-build-symbol" aria-hidden="true">
        {running ? <LoaderCircle size={28} /> : <CircleAlert size={28} />}
      </div>
      <div role="status" aria-live="polite">
        <h2>{running ? "Building your project" : "Build paused"}</h2>
        <p>{running ? "Generating your website files. Your preview will appear here automatically."
          : error || "Your plan is saved. Retry to continue building this project."}</p>
      </div>
      <button type="button" onClick={event => { if (event.detail < 2) (running ? stop : retry)(); }}>
        {running ? <Square size={14} aria-hidden /> : <RotateCw size={15} aria-hidden />}
        {running ? "Stop build" : "Retry build"}
      </button>
    </div>
  </div>;
}

export function BuildBrief({ plan, running, preview }: {
  plan: DemoTurn; running: boolean; preview: () => void;
}) {
  const steps = plan.sections.find(section => section.title === "Build order")?.items;
  return <div className="first-build-brief">
    <p>{running ? "Building your project" : "Build paused"}</p>
    <h3>Project brief</h3>
    <p>{plan.brief}</p>
    {steps?.length ? <><h3>Build order</h3><ol>{steps.map((step,i) => <li key={i}>{step}</li>)}</ol></> : null}
    <button type="button" onClick={preview}>View build status</button>
  </div>;
}
