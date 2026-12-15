"use client";

import { useId, useState } from "react";
import { AccountField, formValue } from "./fields";

export function ConfirmFactor() {
  const id = useId();
  const [recovery, setRecovery] = useState(false);
  return <>
    <AccountField key={String(recovery)} id={id} label={recovery ? "Recovery code" : "Authenticator code"}
      name="identity-code" inputMode={recovery ? "text" : "numeric"} autoComplete="one-time-code"
      pattern={recovery ? undefined : "[0-9]{6}"} required maxLength={recovery ? 128 : 6} />
    {recovery && <input type="hidden" name="use-recovery" value="yes" />}
    <div className="auth-links"><button type="button" onClick={() => setRecovery(!recovery)}>
      {recovery ? "Use authenticator app" : "Use a recovery code"}
    </button></div>
  </>;
}

export async function accountRequest(path: string, body: Record<string, unknown>) {
  const response = await fetch("/api/auth/" + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(response.status === 429 ? "Please wait a minute before trying again."
    : result?.message || "The request could not be completed. Try again.");
  return result;
}

export async function confirmAction(fields: FormData, action: string, newEmail?: string) {
  const { proof } = await accountRequest("workspace-confirm-action", {
    action, newEmail, password: formValue(fields, "password"), code: formValue(fields, "identity-code").trim(),
    recovery: fields.has("use-recovery"),
  });
  if (!proof) throw new Error("Please confirm your identity again.");
  return { headers: { "x-account-confirmation": proof } };
}
