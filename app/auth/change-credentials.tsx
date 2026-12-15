"use client";

import { useId, useState } from "react";
import { notifyAccountTabs } from "./account-events";
import type { useAccountAvailability } from "./availability";
import { authClient } from "./client";
import { accountRequest, ConfirmFactor, confirmAction } from "./confirm-action";
import { AccountField, formValue } from "./fields";
import { requireAccountSuccess, useAccountAction } from "./use-account-action";

export default function ChangeCredentials({ kind, email, availability, twoFactor, onSaved }: {
  kind: "password" | "email";
  email: string;
  availability: ReturnType<typeof useAccountAvailability>;
  twoFactor: boolean;
  onSaved?: (message: string) => void;
}) {
  const id = useId();
  const [step, setStep] = useState<"address" | "current" | "retryNew" | "new">("address");
  const [newEmail, setNewEmail] = useState("");
  const action = useAccountAction();

  function complete(message: string) {
    notifyAccountTabs("security");
    action.setNotice(message);
    onSaved?.(message);
  }

  async function sendCurrent() {
    requireAccountSuccess(await authClient.emailOtp.sendVerificationOtp({
      email, type: "email-verification", fetchOptions: { headers: { "x-account-purpose": "change-email" } },
    }));
  }

  async function resend() {
    if (step === "current") await sendCurrent();
    else {
      await accountRequest("workspace-email/resend", { newEmail });
      setStep("new");
    }
    action.setNotice("Verification code sent again.");
  }

  if (kind === "email" && !availability) return <p role="status">Checking email delivery…</p>;
  if (kind === "email" && !availability.mail) return <p role="alert">
    {availability.failed ? "Couldn’t check email delivery." : "Email delivery is unavailable."}{" "}
    <button type="button" className="secondary" onClick={availability.retry}>Retry</button>
  </p>;

  return <form className="auth-form" onSubmit={(event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    void action.run(async () => {
      if (kind === "password") {
        const newPassword = formValue(fields, "new-password");
        if (newPassword !== formValue(fields, "confirm-password")) throw new Error("The new passwords must match.");
        requireAccountSuccess(await authClient.changePassword({
          currentPassword: formValue(fields, "current-password"), newPassword, revokeOtherSessions: true,
        }));
        form.reset();
        complete("Password changed. Other sessions were signed out.");
      } else if (step === "address") {
        const address = formValue(fields, "new-email").trim().toLowerCase();
        if (address === email.toLowerCase()) throw new Error("Enter a different email address.");
        setNewEmail(address);
        await sendCurrent();
        setStep("current");
      } else if (step === "current") {
        const result = await authClient.emailOtp.requestEmailChange({ newEmail, otp: formValue(fields, "code") });
        // The first code has already been consumed if delivery to the new address failed.
        if (result.error?.code === "MAIL_FAILED") setStep("retryNew");
        requireAccountSuccess(result);
        setStep("new");
      } else if (step === "retryNew") {
        await resend();
      } else {
        requireAccountSuccess(await authClient.emailOtp.changeEmail({
          newEmail, otp: formValue(fields, "code"), fetchOptions: await confirmAction(fields, "/email-otp/change-email", newEmail),
        }));
        setStep("address");
        setNewEmail("");
        complete("Sign-in email changed.");
      }
    });
  }}>
    <fieldset disabled={action.busy}>
      {kind === "password" ? <>
        <AccountField id={id + "-current-password"} label="Current password" name="current-password" type="password" autoComplete="current-password" required maxLength={128} autoFocus />
        <AccountField id={id + "-new-password"} label="New password" name="new-password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} aria-describedby={id + "-length"} />
        <small id={id + "-length"}>Use 12 to 128 characters.</small>
        <AccountField id={id + "-confirm-password"} label="Confirm new password" name="confirm-password" type="password" autoComplete="new-password" required maxLength={128} />
      </> : step === "address" ? <>
        <p>Current sign-in email <bdi>{email}</bdi></p>
        <p>Verify both inboxes, then confirm your identity to save the change.</p>
        <AccountField id={id + "-new-email"} label="New email address" name="new-email" type="email" autoComplete="email" required maxLength={254} autoFocus defaultValue={newEmail} />
      </> : step === "retryNew" ? <p>Try sending the code to <bdi>{newEmail}</bdi> again.</p> : <>
        <p>{step === "current" ? "Check" : "If the address is available, check"} <bdi>{step === "current" ? email : newEmail}</bdi>.
          {" "}Codes expire after 10 minutes.{step === "new" && " Resending keeps the original expiry. Start over if it expires."}</p>
        <AccountField key={step} id={id + "-code"} label={step === "current" ? "Code from your current email" : "Code from your new email"}
          name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required autoFocus />
        {step === "new" && <>
          <AccountField id={id + "-password"} label="Current password" name="password" type="password" autoComplete="current-password" required maxLength={128} />
          {twoFactor && <ConfirmFactor />}
        </>}
      </>}
      <button type="submit" className="secondary">{action.busy ? "Working…" : kind === "password" ? "Save password"
        : step === "address" ? "Send verification code" : step === "current" ? "Verify current email" : step === "retryNew" ? "Retry" : "Save new email"}</button>
    </fieldset>
    {kind === "email" && step !== "address" && <div className="auth-links">
      {step !== "retryNew" && <button type="button" disabled={action.busy} onClick={() => void action.run(resend)}>Resend code</button>}
      <button type="button" disabled={action.busy} onClick={() => { setStep("address"); action.clearFeedback(); }}>Start over</button>
    </div>}
    {action.error && <p className="auth-message" role="alert">{action.error}</p>}
    {action.notice && <p role="status">{action.notice}</p>}
  </form>;
}
