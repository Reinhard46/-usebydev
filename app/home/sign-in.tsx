import { useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { PublicAuthForm, type DialogFlow } from "../auth/auth-screen";
import type { AccountAvailability } from "../auth/availability";
import { authFlows } from "../auth/flow-labels";
import { AccountDialogBusy } from "../auth/use-account-action";
import "../auth/auth.css";
import "../settings/account-security-settings.css";
import styles from "./home.module.css";

type Props = { close: () => void } & (
  { reason: string; recovery?: never } | { recovery: AccountAvailability; reason?: never }
);

export default function SignIn({ reason, recovery, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [flow, setFlow] = useState<DialogFlow>(recovery ? "forgot-password" : "login");
  useLayoutEffect(() => {
    const panel = dialog.current!;
    if (!panel.open) panel.showModal();
    // Dismiss through the parent first so the draft is reset before the dialog closes.
    return () => panel.close();
  }, []);
  useLayoutEffect(() => {
    dialog.current?.querySelector("h2")?.focus({ preventScroll: true });
    dialog.current?.scrollTo(0, 0);
  }, [flow]);

  return <dialog ref={dialog} suppressHydrationWarning={!!recovery} aria-labelledby="account-dialog-title" aria-describedby={flow === "login" ? "home-purpose" : undefined}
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
      <PublicAuthForm flow={flow} initial={recovery} onSwitch={recovery ? undefined : setFlow} onExplore={close} />
    </AccountDialogBusy.Provider>
    {/* Direct visits need the native backdrop before React hydrates the homepage. */}
    {recovery && <script dangerouslySetInnerHTML={{ __html: "document.currentScript?.closest('dialog')?.showModal();" }} />}
  </dialog>;
}
