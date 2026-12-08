import { useEffect, useState } from "react";
import { Check, Copy, X } from "lucide-react";

export type SwitchConfirmation = {
  id: number;
  label: string;
  enabled: boolean;
  input: HTMLInputElement;
};

export default function NotificationSwitchToast({ confirmation, onDismiss }: {
  confirmation: SwitchConfirmation;
  onDismiss: (id: number) => void;
}) {
  const { id, label, enabled, input } = confirmation;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [copied, setCopied] = useState<"success" | "failure">();
  const message = enabled ? "Turned on" : "Turned off";
  const copyLabel = copied === "success" ? "Copied" : copied === "failure" ? "Couldn’t copy. Try again" : "Copy confirmation";

  useEffect(() => {
    if (hovered || focused) return;
    const timer = window.setTimeout(() => onDismiss(id), 5500);
    return () => window.clearTimeout(timer);
  }, [focused, hovered, id, onDismiss]);

  function dismiss() {
    if (focused) input.focus({ preventScroll: true });
    onDismiss(id);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${label}: ${message.toLowerCase()}.`);
      setCopied("success");
    } catch {
      setCopied("failure");
    }
  }

  return <li className="notification-switch-toast" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }} onKeyDown={(event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      dismiss();
    }}>
    <Check size={17} aria-hidden="true" />
    <span className="notification-switch-toast-message" title={label}><span className="sr-only">{label}: </span>{message}</span>
    <button type="button" className="icon-button" aria-label={copyLabel} title={copyLabel} onClick={() => void copy()}>
      {copied === "success" ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
    </button>
    <button type="button" className="icon-button" aria-label="Dismiss confirmation" title="Dismiss confirmation" onClick={dismiss}>
      <X size={15} aria-hidden="true" />
    </button>
  </li>;
}
