import { ArrowRight, Check, ChevronDown, ClipboardList, ScanEye } from "lucide-react";
import { getBriefType } from "../../build/brief-checklist";
import { DemoPlanSections } from "../../build/demo-chat";
import type { DemoTurn } from "../../build/demo-chat";

const previewFeatures = {
  booking: ["A booking page with a section for your services."],
  vehicles: ["A showroom landing page with a collection section.", "Add your vehicle listings to the collection."],
  shop: ["A starter page with the first version of your project outline."],
  general: ["A starter page with an introduction and the first version of your project outline."],
};

export default function BuildActivity({ plan, saved, nextStep, pendingPlan, previewUpdate, generatedBrief, onReview }: {
  plan: DemoTurn;
  saved: boolean;
  nextStep?: string;
  pendingPlan: boolean;
  previewUpdate?: string;
  generatedBrief?: string;
  onReview: () => void;
}) {
  return <div className="project-activity-scroll" tabIndex={0} aria-label="Build activity">
    <section className="project-build-summary" aria-labelledby="project-build-summary-title">
      <div className="project-build-heading">
        <span className="project-build-icon"><ScanEye size={21} aria-hidden="true" /></span>
        <div><h2 id="project-build-summary-title">{previewUpdate ? "Website preview updated" : "Preview ready"}</h2><p>{previewUpdate ?? "Review the website preview beside your applied plan."}</p></div>
      </div>
      <ul className="project-build-status" aria-label="Build status">
        <li><Check size={13} aria-hidden="true" />Plan applied</li>
        <li data-saved={saved}>{saved && <Check size={13} aria-hidden="true" />}{saved ? "Saved on this device" : "Available this session"}</li>
      </ul>
    </section>
    {pendingPlan && <button className="project-review-plan" type="button" onClick={onReview}>
      <span>Review the latest plan in chat</span><ArrowRight size={16} aria-hidden="true" />
    </button>}
    <section className="project-build-details" aria-labelledby="project-preview-features-title">
      <h3 id="project-preview-features-title">What’s in the preview</h3>
      <ul>{(generatedBrief ? [generatedBrief] : previewFeatures[getBriefType(plan.brief)]).map((feature) => <li key={feature}>{feature}</li>)}</ul>
    </section>
    {nextStep && <section className="project-build-details" aria-labelledby="project-next-step-title">
      <h3 id="project-next-step-title">Next on your list</h3>
      <p>{nextStep}</p>
    </section>}
    <details className="project-applied-plan">
      <summary><ClipboardList size={17} aria-hidden="true" /><strong>View applied plan</strong><ChevronDown size={16} aria-hidden="true" /></summary>
      <div><DemoPlanSections turn={plan} /></div>
    </details>
  </div>;
}
