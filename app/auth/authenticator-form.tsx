"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import { ConfirmFactor, confirmAction } from "./confirm-action";
import { notifyAccountTabs } from "./account-events";
import { authClient } from "./client";
import { AccountField, formValue } from "./fields";
import { requireAccountSuccess, useAccountAction } from "./use-account-action";

export default function AuthenticatorForm({ email, enabled, onCancel, onVerified, onSaved }: {
  email: string;
  enabled: boolean;
  onCancel: () => void;
  onVerified: () => void;
  onSaved: (message: string) => void;
}) {
  const id = useId();
  const [setup, setSetup] = useState<{ totpURI: string; backupCodes: string[] }>();
  const [recovery, setRecovery] = useState<string[]>();
  const recoveryHeading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (recovery) recoveryHeading.current?.focus();
  }, [recovery]);
  const [regenerating, setRegenerating] = useState(false);
  const action = useAccountAction();
  const qr = setup && !recovery ? qrcode(0, "M") : undefined;
  if (qr && setup) {
    qr.addData(setup.totpURI);
    qr.make();
  }

  if (recovery) return <div className="auth-form">
    <h3 ref={recoveryHeading} tabIndex={-1} aria-describedby={id + "-instructions"}>
      {regenerating ? "Recovery codes replaced" : "Two-factor authentication enabled"}
    </h3>
    <p id={id + "-instructions"}>Save these recovery codes somewhere safe. Each works once.</p>
    <ul className="account-recovery-codes">{recovery.map((code) => <li key={code}><code>{code}</code></li>)}</ul>
    <button type="button" className="secondary" onClick={() => onSaved(regenerating ? "Recovery codes replaced." : "Two-factor authentication enabled.")}>Done</button>
  </div>;

  return <form className="auth-form" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void action.run(async () => {
      if (setup) {
        requireAccountSuccess(await authClient.twoFactor.verifyTotp({ code: formValue(fields, "code") }));
        setRecovery(setup.backupCodes);
        notifyAccountTabs("security");
        onVerified();
      } else if (regenerating) {
        const result = await authClient.twoFactor.generateBackupCodes({
          password: formValue(fields, "password"), fetchOptions: await confirmAction(fields, "/two-factor/generate-backup-codes"),
        });
        requireAccountSuccess(result);
        if (!result.data) throw new Error("Recovery codes could not be generated.");
        setRecovery(result.data.backupCodes);
      } else if (enabled) {
        requireAccountSuccess(await authClient.twoFactor.disable({
          password: formValue(fields, "password"), fetchOptions: await confirmAction(fields, "/two-factor/disable"),
        }));
        notifyAccountTabs("security");
        onSaved("Two-factor authentication disabled.");
      } else {
        const result = await authClient.twoFactor.enable({ password: formValue(fields, "password") });
        requireAccountSuccess(result);
        if (result.data?.method !== "totp") throw new Error("Authenticator setup could not start.");
        setSetup(result.data);
      }
    });
  }}>
    <fieldset disabled={action.busy}>
      {setup && qr ? <>
        <p>Scan the QR code in an authenticator app, then enter its current six-digit code.</p>
        {/* The QR code is generated locally from this account’s one-time setup secret. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="account-auth-qr" src={qr.createDataURL(4, 12)} width={172} height={172} alt="Authenticator setup QR code" />
        <details><summary>Enter the setup key manually</summary><code className="account-auth-key">{new URL(setup.totpURI).searchParams.get("secret")}</code></details>
        <AccountField id={id + "-code"} label="Authenticator code" name="code" inputMode="numeric" autoComplete="one-time-code"
          pattern="[0-9]{6}" maxLength={6} required autoFocus />
      </> : <>
        <p className="account-auth-intro">{regenerating
          ? <>Generating new codes for <bdi>{email}</bdi> will invalidate the old ones.</>
          : enabled ? <>Two-factor authentication is on for <bdi>{email}</bdi>. Enter your password to turn it off.</>
          : <>Confirm your password to connect an authenticator app to <bdi>{email}</bdi>.</>}</p>
        <AccountField key={regenerating ? "replace" : enabled ? "disable" : "enable"} id={id + "-password"}
          label="Current password" name="password" type="password" autoComplete="current-password" maxLength={128} required autoFocus />
        {enabled && <ConfirmFactor key={regenerating ? "replace-factor" : "disable-factor"} />}
      </>}
      <button type="submit" className="secondary">{action.busy ? "Working…" : setup ? "Verify authenticator"
        : regenerating ? "Generate recovery codes" : enabled ? "Disable two-factor authentication" : "Continue setup"}</button>
    </fieldset>
    {enabled && !setup && <div className="auth-links"><button type="button" disabled={action.busy}
      onClick={() => { action.clearFeedback(); setRegenerating(!regenerating); }}>{regenerating ? "Back to two-factor settings" : "Replace recovery codes"}</button></div>}
    {action.error && <p className="auth-message" role="alert">{action.error}</p>}
    <div className="account-dialog-actions"><button type="button" className="secondary" disabled={action.busy} onClick={onCancel}>Cancel</button></div>
  </form>;
}
