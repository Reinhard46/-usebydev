import type { LucideIcon } from "lucide-react";
import "./settings-controls.css";

export default function SettingSwitch({ label, description, icon: Icon, checked, onChange }: {
  label: string;
  description?: string;
  icon?: LucideIcon;
  checked: boolean;
  onChange?: (checked: boolean, input: HTMLInputElement) => void;
}) {
  return <label className={Icon ? "setting-row" : "setting-row setting-row-text"}>
    {Icon && <Icon size={17} aria-hidden="true" />}
    <span className="setting-label">{label}{description && <small>{description}</small>}</span>
    <span className="setting-toggle">
      <input type="checkbox" className="sr-only" role="switch" aria-label={label} checked={checked} disabled={!onChange}
        onChange={({ currentTarget }) => onChange?.(currentTarget.checked, currentTarget)} />
      <span className="setting-switch" aria-hidden="true" />
    </span>
  </label>;
}
