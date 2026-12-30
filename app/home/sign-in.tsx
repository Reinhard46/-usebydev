import { useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { PublicAuthForm, type DialogFlow } from "../auth/auth-screen";
import { authFlows } from "../auth/flow-labels";
import { AccountDialogBusy } from "../auth/use-account-action";
import "../auth/auth.css";
import "../settings/account-security-settings.css";
import styles from "./home.module.css";

export default function SignIn({ reason, close }: { reason: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [flow, setFlow] = useState<DialogFlow>("login");
  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    // Dismiss through the parent first so the draft is reset before the dialog closes.
    return () => panel.close();
  }, []);
  useLayoutEffect(() => {
    dialog.current?.querySelector("h2")?.focus({ preventScroll: true });
    dialog.current?.scrollTo(0, 0);
  }, [flow]);

  return <dialog ref={dialog} aria-labelledby="account-dialog-title" aria-describedby={flow === "login" ? "home-purpose" : undefined}
    className={`account-dialog ${styles.dialog}`}
    onCancel={event => {
      event.stopPropagation();
      event.preventDefault();
      if (!busy) close();
    }}
    onClick={event => {
      if (busy || event.target !== event.currentTarget) return;
      const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)
        close();
    }}>
    <header className="account-dialog-heading">
      <h2 tabIndex={-1} id="account-dialog-title">{authFlows[flow].title}</h2>
      <button className="icon-button" type="button" disabled={busy} aria-label="Close dialog" onClick={close}>
        <X size={20} />
      </button>
    </header>
    <p id="home-purpose">{flow === "login" ? reason : authFlows[flow].description}</p>
    <AccountDialogBusy.Provider value={setBusy}>
      <PublicAuthForm flow={flow} onSwitch={setFlow} onExplore={close} />
    </AccountDialogBusy.Provider>
  </dialog>;
}
