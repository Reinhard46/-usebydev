"use client";

import { useId, useState } from "react";
import { authClient } from "./client";
import { AccountField, formValue } from "./fields";
import { requireAccountSuccess, useAccountAction } from "./use-account-action";

export default function ChangeCredentials({ kind, email, canMail, onSaved }: {
  kind: "password" | "email";
  email: string;
  canMail: boolean;
  onSaved?: (message: string) => void;
}) {
  const id = useId();
  const [step, setStep] = useState<"address" | "current" | "new">("address");
  const [newEmail, setNewEmail] = useState("");
  const action = useAccountAction();

  function complete(message: string) {
    action.setNotice(message);
    onSaved?.(message);
  }

  return <form className="auth-form" onSubmit={(event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void action.run(async () => {
      if (kind === "password") {
        const newPassword = formValue(fields, "new-password");
        if (newPassword !== formValue(fields, "confirm-password")) throw new Error("The new passwords must match.");
        const result = await authClient.changePassword({
          currentPassword: formValue(fields, "current-password"), newPassword, revokeOtherSessions: true,
        });
        requireAccountSuccess(result);
        form.reset();
        complete("Password changed. Other sessions were signed out.");
        return;
      }
      if (!canMail) throw new Error("Account email delivery is not connected.");
      if (step === "address") {
        const address = formValue(fields, "new-email").trim().toLowerCase();
        if (address === email.toLowerCase()) throw new Error("Enter a different email address.");
        requireAccountSuccess(await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" }));
        setNewEmail(address);
        setStep("current");
        action.setNotice(`Enter the verification code sent to ${email}.`);
      } else if (step === "current") {
        requireAccountSuccess(await authClient.emailOtp.requestEmailChange({ newEmail, otp: formValue(fields, "code") }));
        setStep("new");
        action.setNotice(`Enter the verification code sent to ${newEmail}.`);
      } else {
        requireAccountSuccess(await authClient.emailOtp.changeEmail({ newEmail, otp: formValue(fields, "code") }));
        setStep("address");
        complete("Sign-in email changed.");
      }
    });
  }}>
    {!canMail && kind === "email" && <p>Changing your sign-in email requires a connected email sender.</p>}
    <fieldset disabled={action.busy || (kind === "email" && !canMail)}>
      {kind === "password" ? <>
        <AccountField id={id + "-current-password"} label="Current password" name="current-password" type="password" autoComplete="current-password" required maxLength={128} autoFocus />
        <AccountField id={id + "-new-password"} label="New password" name="new-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
        <AccountField id={id + "-confirm-password"} label="Confirm new password" name="confirm-password" type="password" autoComplete="new-password" required maxLength={128} />
      </> : step === "address" ? <>
        <p>Current sign-in email {email}</p>
        <AccountField id={id + "-new-email"} label="New email address" name="new-email" type="email" autoComplete="email" required maxLength={254} autoFocus />
      </> : <AccountField key={step} id={id + "-code"} label={step === "current" ? "Code from your current email" : "Code from your new email"}
        name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoFocus />}
      <button type="submit" className="secondary">{action.busy ? "Working…" : kind === "password" ? "Save password"
        : step === "address" ? "Send verification code" : step === "current" ? "Verify current email" : "Save new email"}</button>
    </fieldset>
    {kind === "email" && step !== "address" && <div className="auth-links">
      {step === "current" && <button type="button" disabled={action.busy} onClick={() => void action.run(async () => {
        requireAccountSuccess(await authClient.emailOtp.sendVerificationOtp({ email, type: "email-verification" }));
        action.setNotice("Verification code sent again.");
      })}>Resend code</button>}
      <button type="button" disabled={action.busy} onClick={() => { setStep("address"); action.setNotice(""); }}>Start over</button>
    </div>}
    {action.error && <p className="auth-message" role="alert">{action.error}</p>}
    {action.notice && <p role="status">{action.notice}</p>}
  </form>;
}
