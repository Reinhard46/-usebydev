import { useId } from "react";
import type { LucideIcon } from "lucide-react";
import "./settings-controls.css";

export default function SettingSwitch({ label, description, icon: Icon, checked, showState, onChange }: {
  label: string;
  description?: string;
  icon?: LucideIcon;
  checked: boolean;
  showState?: boolean;
  onChange?: (checked: boolean, input: HTMLInputElement) => void;
}) {
  const descriptionId = useId();
  return <label className={Icon ? "setting-row" : "setting-row setting-row-text"}>
    {Icon && <Icon size={17} aria-hidden="true" />}
    <span className="setting-label">{label}{description && <small id={descriptionId}>{description}</small>}</span>
    <span className="setting-toggle">
      {showState && <span className="setting-switch-state" aria-hidden="true">{checked ? "On" : "Off"}</span>}
      <input type="checkbox" className="sr-only" role="switch" aria-label={label} aria-describedby={description ? descriptionId : undefined} checked={checked} disabled={!onChange}
        onChange={({ currentTarget }) => onChange?.(currentTarget.checked, currentTarget)} />
      <span className="setting-switch" aria-hidden="true" />
    </span>
  </label>;
}
