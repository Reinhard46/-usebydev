"use client";

import { useState } from "react";
import { ArrowRight, Check, ChevronDown, Columns3, Minus, TableProperties, Zap } from "lucide-react";
import { PlanArt } from "./plan-art";
import "./plans-settings.css";

// Proposed features for the design preview only. This list never grants access.
const proposals = [
  {
    name: "Solo", kind: "solo", intro: "For developers building their own sites and apps.",
    features: ["Custom domains", "Automatic cloud backups", "Private preview links"],
    credits: "Individual",
  },
  {
    name: "Studio", kind: "studio", intro: "For small teams working together on client projects.",
    features: ["Shared project spaces", "Client feedback on previews", "Team permissions"],
    credits: "Shared",
  },
  {
    name: "Scale", kind: "scale", intro: "For organisations managing several teams and workspaces.",
    features: ["Centralised billing", "Usage reports by team", "Single sign-on"],
    credits: "By team",
  },
] as const;

function PlanComparison() {
  const rows = [
    { name: "Drafts, previews and backups", from: 0 },
    ...proposals.flatMap((plan, index) => plan.features.map(name => ({ name, from: index + 1 }))),
  ];
  return <div className="pc-matrix">
    <table>
      <caption className="sr-only">Current Free plan and proposed plan features</caption>
      <thead><tr><th scope="col">Features</th><th scope="col">Free</th>
        {proposals.map(plan => <th key={plan.kind} scope="col" data-tier={plan.kind}>{plan.name}</th>)}
      </tr></thead>
      <tbody>
        {rows.map(({ name, from }) => <tr key={name}>
          <th scope="row">{name}</th>
          {Array.from({ length: proposals.length + 1 }, (_, column) => <td key={column}>
            {column >= from ? <Check aria-hidden="true" size={16} /> : <Minus className="pc-minus" aria-hidden="true" size={14} />}
            <span className="sr-only">{column >= from ? "Included" : "Not included"}</span>
          </td>)}
        </tr>)}
        <tr><th scope="row">Credit balance</th><td>None</td>
          {proposals.map(plan => <td key={plan.kind}>{plan.kind === "solo" ? "Personal" : plan.credits}</td>)}
        </tr>
      </tbody>
    </table>
  </div>;
}

export default function PlansSettings({ onOpenBilling }: { onOpenBilling: () => void }) {
  const [compare, setCompare] = useState(false);
  return <>
    <section className="pc-account" aria-labelledby="pc-plan">
      <div className="pc-identity">
        <span className="pc-brand" aria-hidden="true" />
        <div>
          <h2 id="pc-plan">Free plan <span>Active</span></h2>
          <p>Drafts, build plans, previews and backups</p>
        </div>
      </div>
      <div className="pc-credit">
        <h2><Zap size={16} aria-hidden="true" />Build credits</h2>
        <p>No credits required</p>
      </div>
      <button type="button" className="secondary" onClick={onOpenBilling}>Billing &amp; Usage <ArrowRight size={15} aria-hidden="true" /></button>
    </section>

    <section aria-labelledby="pc-explore">
      <div className="pc-explore">
        <div>
          <h2 id="pc-explore">Explore plans <span>Preview</span></h2>
          <p>Only the Free plan is available today. We’re still deciding on features and pricing.</p>
        </div>
        <div className="pc-modes" role="group" aria-label="Plan view">
          <button type="button" aria-pressed={!compare} aria-controls="pc-options" onClick={() => setCompare(false)}>
            <Columns3 size={15} aria-hidden="true" />Overview
          </button>
          <button type="button" aria-pressed={compare} aria-controls="pc-options" onClick={() => setCompare(true)}>
            <TableProperties size={15} aria-hidden="true" />Compare
          </button>
        </div>
      </div>
      <div id="pc-options">
        {compare ? <PlanComparison /> : <div className="pc-grid">
          {proposals.map((plan, index) => <article key={plan.kind} data-tier={plan.kind} aria-labelledby={"pc-" + plan.kind}>
            <PlanArt kind={plan.kind} />
            <div className="pc-info">
              <h3 id={"pc-" + plan.kind}>{plan.name}</h3>
              <p>{plan.intro}</p>
              <h4>Everything in {index === 0 ? "Free" : proposals[index - 1].name}, plus</h4>
              <ul>{plan.features.map(feature => <li key={feature}><Check size={15} aria-hidden="true" />{feature}</li>)}</ul>
              <div className="pc-allocation"><Zap size={15} aria-hidden="true" />{plan.credits === "By team" ? "Credits by team" : plan.credits + " credits"}</div>
            </div>
          </article>)}
        </div>}
      </div>
    </section>

    <section className="pc-faq" aria-label="Credits and pricing questions">
      <details>
        <summary>How would build credits work?<ChevronDown aria-hidden="true" size={16} /></summary>
        <p>One option is to use credits for AI-assisted builds. Solo would have a personal balance, Studio would share a balance, and Scale would let each team manage its own. The Free plan currently uses no credits.</p>
      </details>
      <details>
        <summary>Will I be charged if pricing changes?<ChevronDown aria-hidden="true" size={16} /></summary>
        <p>There’s no payment scheduled on Free. If paid plans become available, you’ll see the price and what’s included before deciding whether to upgrade.</p>
      </details>
    </section>
  </>;
}
