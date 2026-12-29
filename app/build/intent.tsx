import { BuildUsage } from "./build-usage";
import { Hammer, ListChecks, MessageCircle } from "lucide-react";
import AppSelect from "../ui/app-select";
import "./intent.css";

const choices = [
  { id: "ask", label: "Ask", icon: MessageCircle, help: "Answer without changing files" },
  { id: "plan", label: "Plan", icon: ListChecks, help: "Prepare steps for your approval" },
  { id: "build", label: "Build", icon: Hammer, help: "Create or update the preview" },
] as const;

export type Intent = (typeof choices)[number]["id"];

type IntentProps = {
  value: Intent; onChange: (value: Intent) => void; busy: boolean;
};

const options = choices.map(({ id, label, icon: Icon }) => ({
  value: id, label, prefix: <Icon size={16} aria-hidden="true" />,
}));

export function IntentPicker({ value, onChange, busy }: IntentProps) {
  return <span className="build-mode" data-tooltip-disabled>
    <AppSelect label="Chat mode" value={value} options={options} disabled={busy}
      withinWorkspace preferAbove onChange={onChange} />
  </span>;
}

export function IntentControl({ value, onChange, busy }: IntentProps) {
  return <div className="intent-bar" role="group" aria-label="Chat mode">
    {choices.map(({ id, label, icon: Icon, help }) =>
      <button key={id} type="button" aria-pressed={value===id} title={help}
        disabled={busy} onClick={() => onChange(id)}><Icon size={15} />{label}</button>)}
    <BuildUsage busy={busy} />
  </div>;
}
