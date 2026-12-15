import { useEffect, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import "./notification-switch-toast.css";

export type PreferenceConfirmation = {
  id: number;
  message: string;
  label?: string;
  trigger: HTMLElement;
};

export default function NotificationSwitchToast({ confirmation, onDismiss, autoDismiss = true }: {
  confirmation: PreferenceConfirmation;
  onDismiss: (id: number) => void;
  autoDismiss?: boolean;
}) {
  const { id, label, message, trigger } = confirmation;
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [copied, setCopied] = useState<"success" | "failure">();
  const copyLabel = copied === "success" ? "Copied" : copied === "failure" ? "Couldn’t copy. Try again" : "Copy confirmation";

  useEffect(() => {
    if (!autoDismiss || hovered || focused) return;
    const timer = window.setTimeout(() => onDismiss(id), 5500);
    return () => window.clearTimeout(timer);
  }, [autoDismiss, focused, hovered, id, onDismiss]);

  function dismiss() {
    if (focused) trigger.focus({ preventScroll: true });
    onDismiss(id);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(label ? `${label}: ${message.toLowerCase()}.` : message);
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
    <span className="notification-switch-toast-message" title={label}>{label && <span>{label} </span>}{label ? message.toLowerCase() : message}</span>
    <button type="button" className="icon-button" aria-label={copyLabel} title={copyLabel} onClick={() => void copy()}>
      {copied === "success" ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
    </button>
    <button type="button" className="icon-button" aria-label="Dismiss confirmation" title="Dismiss confirmation" onClick={dismiss}>
      <X size={15} aria-hidden="true" />
    </button>
  </li>;
}
