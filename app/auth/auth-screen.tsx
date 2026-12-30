"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { isAdminDestination } from "../admin/destinations";
import { useRouter } from "next/navigation";
import { useLegalReader } from "../legal/use-legal-reader";
import { legalDocumentHref } from "../settings/legal-data";
import { supportTicketIdPattern } from "../settings/support-data";
import { notifyAccountTabs } from "./account-events";
import { useAccountAvailability } from "./availability";
import ChangeCredentials from "./change-credentials";
import { authClient, useAccountSession } from "./client";
import { AccountField, formValue } from "./fields";
import type { AuthFlow } from "./flow-labels";
import { requireAccountSuccess, useAccountAction } from "./use-account-action";

const pendingEmailKey = "usebydev.pending-account-email";
const mailFlows = new Set<AuthFlow>(["register", "verify-email", "forgot-password"]);
const submitLabels = {
  login: "Sign in", register: "Create account", "verify-email": "Verify email", "forgot-password": "Send reset link",
  "reset-password": "Reset password", "two-factor": "Verify sign-in",
} as const;

function rememberEmail(email: string) {
  try { sessionStorage.setItem(pendingEmailKey, email); } catch { /* The email can be entered on the next page. */ }
}

function settingsReturn() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next) return "/build";
  const supportTicketPrefix = "/settings/support#ticket-";
  if (next.startsWith(supportTicketPrefix) && supportTicketIdPattern.test(next.slice(supportTicketPrefix.length))) return next;
  if (isAdminDestination(next)) return next;
  if (/^\/settings\/[a-z0-9-]+$/.test(next) ||
      /^\/projects\/[a-zA-Z0-9_-]+(?:\/(?:preview|github))?$/.test(next) ||
      next === "/change-password" || next === "/change-email") return next;
  const accountPages = ["/settings/profile", "/settings/security", "/settings/sessions", "/settings/audit", "/settings/support", "/settings/privacy",
    "/settings/legal", legalDocumentHref("terms")];
  return accountPages.includes(next) || /^\/projects\/[A-Za-z0-9_-]{1,128}$/.test(next) ? next : "/build";
}

function completeSignIn() {
  notifyAccountTabs("identity");
  try { sessionStorage.removeItem(pendingEmailKey); } catch { /* Storage is optional for the sign-in form. */ }
  window.location.assign(settingsReturn());
}

function CredentialPage({ kind }: { kind: "password" | "email" }) {
  const session = useAccountSession();
  const availability = useAccountAvailability();
  if (session.isPending) return <p role="status">Checking your sign-in…</p>;
  if (!session.data) return <div className="auth-links"><Link href="/login?next=/settings/security">Sign in to continue</Link></div>;
  return <>
    <ChangeCredentials kind={kind} email={session.data.user.email} availability={availability} twoFactor={!!session.data.user.twoFactorEnabled}
      onSaved={() => void session.refetch()} />
    <div className="auth-links"><Link href="/settings/security">Back to Account &amp; Security</Link></div>
  </>;
}

export function PublicAuthForm({ flow, onSwitch }: {
  flow: keyof typeof submitLabels;
  onSwitch?: (next: "register" | "login") => void;
}) {
  const { onRead, reader } = useLegalReader();
  const availability = useAccountAvailability();
  const action = useAccountAction();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [backup, setBackup] = useState(false);
  const [verifyRequired, setVerifyRequired] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [resetKey, setResetKey] = useState("");
  const [resetReady, setResetReady] = useState(flow !== "reset-password");
  const [requested, setRequested] = useState<"link" | "code" | null>(null);
  const [useCode, setUseCode] = useState(false);
  const [loginMessage, setLoginMessage] = useState("");
  const [destination, setDestination] = useState("/build");
  const needsMail = mailFlows.has(flow);
  const canSubmit = Boolean(availability?.configured) && (!needsMail || Boolean(availability?.mail));
  const verify = flow === "verify-email";
  const reset = flow === "reset-password";
  const recovery = flow === "forgot-password";
  const social = (flow === "login" || flow === "register") && availability?.google;
  const twoFactor = flow === "two-factor";

  useEffect(() => {
    try {
      const pending = sessionStorage.getItem(pendingEmailKey);
      if (pending) setEmail(current => current || pending);
    } catch { }
    setDestination(settingsReturn());
    if (flow === "reset-password") {
      const key = new URLSearchParams(window.location.hash.slice(1)).get("reset");
      if (key) {
        setResetKey(key);
        window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      }
      setResetReady(true);
    }
    if (flow === "login") {
      const query = new URLSearchParams(window.location.search);
      if (query.has("error")) setLoginMessage("Google sign-in didn’t finish. If you already have an account, sign in with your email and password.");
      else if (query.get("reset") === "done") setLoginMessage("Password updated. Sign in with your new password.");
      else if (query.get("verified") === "1") setLoginMessage("Email verified. You can sign in now.");
    }
    const loggedOut = !onSwitch && flow === "login" && new URLSearchParams(window.location.search).get("signedOut") === "1";
    setSignedOut(loggedOut);
    if (loggedOut) notifyAccountTabs("identity");
  }, [flow, onSwitch]);

  function switchForm(next: "register" | "login") {
    if (action.busy) return;
    action.clearFeedback();
    setVerifyRequired(false);
    onSwitch?.(next);
  }

  function go(next: string) {
    const destination = settingsReturn();
    const separator = next.includes("?") ? "&" : "?";
    router.push(destination === "/build" ? next : next + separator + "next=" + encodeURIComponent(destination));
  }

  function accountLink(path: string) {
    return destination === "/build" && path !== "/login" ? path : path + "?next=" + encodeURIComponent(destination);
  }

  async function startGoogle() {
    const result = await authClient.signIn.social({
      provider: "google", callbackURL: settingsReturn(), errorCallbackURL: accountLink("/login"),
    });
    requireAccountSuccess(result);
  }

  async function submit(fields: FormData) {
    const address = email.trim().toLowerCase();
    const password = formValue(fields, "password");
    if (flow === "login") {
      rememberEmail(address);
      setVerifyRequired(false);
      const result = await authClient.signIn.email({ email: address, password, rememberMe: fields.has("remember") });
      if (result.error?.code === "EMAIL_NOT_VERIFIED") setVerifyRequired(true);
      requireAccountSuccess(result);
      if (result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect) go("/two-factor");
      else completeSignIn();
    } else if (flow === "register") {
      if (password !== formValue(fields, "confirm")) throw new Error("The passwords must match.");
      requireAccountSuccess(await authClient.signUp.email({ name: formValue(fields, "name").trim(), email: address, password }));
      rememberEmail(address);
      go("/verify-email");
    } else if (verify) {
      requireAccountSuccess(await authClient.emailOtp.verifyEmail({ email: address, otp: formValue(fields, "code") }));
      rememberEmail(address);
      go("/login?verified=1");
    } else if (recovery) {
      if (useCode) {
        requireAccountSuccess(await authClient.emailOtp.requestPasswordReset({ email: address }));
      } else {
        requireAccountSuccess(await authClient.requestPasswordReset({ email: address }));
      }
      rememberEmail(address);
      setRequested(useCode ? "code" : "link");
      if (useCode) go("/reset-password");
    } else if (reset) {
      if (password !== formValue(fields, "confirm")) throw new Error("The passwords must match.");
      if (resetKey) {
        const result = await authClient.resetPassword({ token: resetKey, newPassword: password });
        if (result.error?.code === "INVALID_TOKEN") throw new Error("This link has expired or was used. Request a new link below.");
        requireAccountSuccess(result);
      } else {
        requireAccountSuccess(await authClient.emailOtp.resetPassword({ email: address, otp: formValue(fields, "code"), password }));
        rememberEmail(address);
      }
      setResetKey("");
      notifyAccountTabs("identity");
      go("/login?reset=done");
    } else {
      const code = formValue(fields, "code").trim();
      const result = backup ? await authClient.twoFactor.verifyBackupCode({ code }) : await authClient.twoFactor.verifyTotp({ code });
      requireAccountSuccess(result);
      completeSignIn();
    }
  }

  if (!resetReady) return <p role="status">Opening recovery form…</p>;
  return <>
    {loginMessage && <p role="status">{loginMessage}</p>}
    {signedOut && <p role="status">You’re signed out.</p>}
    <div className="auth-availability" style={onSwitch ? undefined : { display: "contents" }}>
    {availability?.failed ? <p role="alert">Couldn’t check account services. <button type="button" className="secondary" onClick={availability.retry}>Retry</button></p>
      : availability && (!availability.configured || (needsMail && !availability.mail)) &&
      <p className="auth-message" role="status">{availability.configured ? "Account email delivery is pending. You’ll be able to use this form once a sender is connected."
        : "Usebydev sign-in is not configured."}</p>}
    </div>
    {reader}
    {(flow === "register" || flow === "login") && <p className="auth-links">
      <a href={legalDocumentHref("privacy")} aria-haspopup="dialog" onClick={onRead}>Privacy Policy</a>
      <a href={legalDocumentHref("terms")} aria-haspopup="dialog" onClick={onRead}>Terms of Service</a>
      {!onSwitch && <a href="/settings/support#privacy-contact" target="_blank" rel="noopener">Privacy and account help</a>}
    </p>}
    <form className="auth-form" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      void action.run(() => submit(fields));
    }}>
      <fieldset disabled={!canSubmit || action.busy}>
        {flow === "register" && <AccountField id="auth-name" label="Name" name="name" autoComplete="name" required maxLength={80} />}
        {!twoFactor && !resetKey && <AccountField id="auth-email" label="Email address" name="email" type="email" autoComplete="email" value={email}
          onChange={(event) => { setEmail(event.currentTarget.value); setRequested(null); }} maxLength={254} required />}
        {(verify || (reset && !resetKey) || twoFactor) && <AccountField key={String(backup)} id="auth-code" name="code"
          label={backup ? "Recovery code" : "Verification code"} autoComplete="one-time-code"
          inputMode={backup ? "text" : "numeric"} pattern={backup ? undefined : "[0-9]{6}"} maxLength={backup ? 64 : 6} required />}
        {(flow === "login" || flow === "register" || reset) && <AccountField id="auth-password" label={reset ? "New password" : "Password"}
          name="password" type="password" autoComplete={flow === "login" ? "current-password" : "new-password"}
          minLength={flow === "login" ? undefined : 12} maxLength={128} required />}
        {(flow === "register" || reset) && <AccountField id="auth-confirm" label="Confirm password" name="confirm"
          type="password" autoComplete="new-password" maxLength={128} required />}
        {flow === "login" && <label className="auth-checkbox"><input type="checkbox" name="remember" />Keep me signed in</label>}
        <button type="submit" className="secondary">{action.busy ? "Working…" : recovery && useCode ? "Send reset code" : submitLabels[flow]}</button>
      </fieldset>
      {social && <button type="button" className="secondary auth-google" disabled={action.busy || !availability.configured}
        onClick={() => void action.run(startGoogle)}>Continue with Google</button>}
      {requested === "link" && <p role="status">If an account matches that email, a reset link will arrive shortly. It expires in 15 minutes. Check your spam folder too.</p>}
      {action.error && <p className="auth-message" role="alert">{action.error}</p>}
      {action.notice && <p role="status">{action.notice}</p>}
    </form>
    <div className="auth-links">
      {flow === "login" ? <>
        <Link href={accountLink("/forgot-password")}>Forgot password?</Link>
        {onSwitch ? <button type="button" disabled={action.busy} onClick={() => switchForm("register")}>Create account</button>
          : <Link href={accountLink("/register")}>Create account</Link>}
        {verifyRequired && <Link href={accountLink("/verify-email")}>Verify email</Link>}
      </> : onSwitch ? <button type="button" disabled={action.busy} onClick={() => switchForm("login")}>Back to sign in</button>
        : <Link href={accountLink("/login")}>Back to sign in</Link>}
      {recovery && <button type="button" disabled={action.busy}
        onClick={() => { setUseCode(!useCode); setRequested(null); action.clearFeedback(); }}>
        {useCode ? "Use an email link instead" : "Use an email code instead"}
      </button>}
      {verify && <button type="button" disabled={action.busy || !canSubmit}
        onClick={() => void action.run(async () => {
          const field = document.getElementById("auth-email") as HTMLInputElement | null;
          if (!field?.validity.valid) { field?.focus(); throw new Error("Enter a valid email address first."); }
          requireAccountSuccess(await authClient.emailOtp.sendVerificationOtp({ email: email.trim().toLowerCase(), type: "email-verification" }));
          action.setNotice("If your account needs verification, you’ll receive a code.");
        })}>Resend code</button>}
      {reset && <Link href={accountLink("/forgot-password")}>Request another link or code</Link>}
      {twoFactor && <button type="button" disabled={action.busy} onClick={() => setBackup(!backup)}>{backup ? "Use authenticator app" : "Use a recovery code"}</button>}
      {!onSwitch && flow !== "login" && <Link href="/build">Back to workspace</Link>}
    </div>
  </>;
}

export default function AuthScreen({ flow }: { flow: AuthFlow }) {
  if (flow === "change-password" || flow === "change-email") return <CredentialPage kind={flow === "change-password" ? "password" : "email"} />;
  return <PublicAuthForm key={flow} flow={flow} />;
}
