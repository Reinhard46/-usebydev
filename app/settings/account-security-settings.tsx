import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { Mail, Monitor, X } from "lucide-react";
import { useAccountAvailability } from "../auth/availability";
import { AccountSessions } from "../auth/account-sessions";
import AuthenticatorForm from "../auth/authenticator-form";
import ChangeCredentials from "../auth/change-credentials";
import { ConfirmFactor, confirmAction } from "../auth/confirm-action";
import { authClient, useAccountSession } from "../auth/client";
import { AccountField, formValue } from "../auth/fields";
import { platformOwnerRole } from "../auth/platform-role";
import { AccountDialogBusy, requireAccountSuccess, useAccountAction } from "../auth/use-account-action";
import { notifyAccountTabs } from "../auth/account-events";
import type { WorkspaceProfileState } from "./use-workspace-profile";
import "./account-security-settings.css";

type AccountAction = "profileEmail" | "email" | "password" | "authentication" | "sessions" | "logout" | "deletion";
const actionTitles: Record<AccountAction, string> = {
  profileEmail: "Change profile email",
  email: "Change email",
  password: "Change password",
  authentication: "Two-factor authentication",
  sessions: "Active sessions",
  logout: "Confirm log out",
  deletion: "Delete account",
};

function AccountCard({ id, title, children, danger = false }: { id: string; title: string; children: ReactNode; danger?: boolean }) {
  return <section className={`appearance-card account-card${danger ? " account-danger" : ""}`} aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    {children}
  </section>;
}

function AccountDialog({ action, children, onClose }: { action: AccountAction; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => setSlow(true), 25_000);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [busy]);
  useLayoutEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    if (action === "authentication") panel?.querySelector("input")?.focus({ preventScroll: true });
    return () => panel?.close();
  }, [action]);

  return <dialog ref={dialog} className="account-dialog" aria-labelledby="account-dialog-title"
    onCancel={(event) => { event.stopPropagation(); if (busy) event.preventDefault(); }} onClose={(event) => {
      event.stopPropagation();
      if (!event.currentTarget.open) onClose();
    }}>
    <header className="account-dialog-heading">
      <h2 id="account-dialog-title">{actionTitles[action]}</h2>
      <button type="button" className="icon-button" disabled={busy} aria-label="Close dialog" onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
    </header>
    <AccountDialogBusy.Provider value={setBusy}>{children}</AccountDialogBusy.Provider>
    {slow && <p role="status">Still waiting for a response. The change may already have gone through.{" "}
      <button type="button" className="secondary" onClick={() => window.location.reload()}>Reload to check status</button></p>}
    {action !== "authentication" && <div className="account-dialog-actions">
      <button type="button" className="secondary" disabled={busy} onClick={() => dialog.current?.close()}>{action === "sessions" ? "Done" : "Cancel"}</button>
    </div>}
  </dialog>;
}

export function TwoFactorDialog({ session, onClose }: {
  session: ReturnType<typeof useAccountSession>;
  onClose: (message?: string) => void;
}) {
  const user = session.data?.user;
  if (!user) return null;
  return <AccountDialog key={user.id} action="authentication" onClose={onClose}>
    <AuthenticatorForm email={user.email} enabled={Boolean(user.twoFactorEnabled)}
      onCancel={() => onClose()} onVerified={() => void session.refetch()} onSaved={(message) => {
        onClose(message);
        void session.refetch();
      }} />
  </AccountDialog>;
}

function ProfileEmailForm({ profile, onSaved }: { profile: WorkspaceProfileState; onSaved: (message: string) => void }) {
  const action = useAccountAction();
  const [base] = useState(profile.current);
  const [draft, setDraft] = useState(base?.details.email ?? "");
  if (!base) return null;
  const email = draft.trim();
  const changed = email !== base.details.email.trim();
  return <form className="auth-form" onSubmit={(event) => {
    event.preventDefault();
    if (!changed || base.revision !== profile.current?.revision) return;
    void action.run(async () => {
      await profile.save(base, { ...base.details, email });
      onSaved(email ? "Profile email saved." : "Profile email removed.");
    });
  }}>
    <p id="account-email-hint">This private address is separate from your sign-in email. Leave it blank to remove it.</p>
    <AccountField id="profile-email-draft" name="profile-email" label="Profile email" type="email" autoComplete="email" maxLength={254}
      value={draft} onChange={(event) => { setDraft(event.target.value); action.clearFeedback(); }} disabled={action.busy} autoFocus aria-describedby="account-email-hint" />
    {base.revision !== profile.current?.revision
      ? <p role="alert">Your profile changed elsewhere. Close this dialog and open it again.</p>
      : changed && <button type="submit" className="secondary" disabled={action.busy}>
        {action.busy ? "Saving…" : email ? "Save email" : "Remove email"}
      </button>}
    {action.error && <p className="auth-message" role="alert">{action.error}</p>}
  </form>;
}

function AccountExitForm({ deleting, twoFactor, onDone }: { deleting: boolean; twoFactor: boolean; onDone: () => void }) {
  const action = useAccountAction();
  return <form className="auth-form" onSubmit={(event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void action.run(async () => {
      if (deleting) {
        if (formValue(fields, "confirmation").trim() !== "DELETE") throw new Error("Type DELETE to confirm account deletion.");
        const fetchOptions = twoFactor ? await confirmAction(fields, "/delete-user") : undefined;
        requireAccountSuccess(await authClient.deleteUser({ password: formValue(fields, "password"), fetchOptions }));
      } else {
        requireAccountSuccess(await authClient.signOut({}));
      }
      notifyAccountTabs("identity");
      onDone();
    });
  }}>
    <p>{deleting ? "This permanently deletes your Usebydev account and ends its sessions. Projects saved in this browser stay available."
      : "Log out of the Usebydev account on this device?"}</p>
    <fieldset disabled={action.busy}>
      {deleting && <>
        <AccountField id="delete-current-password" label="Current password" name="password" type="password" autoComplete="current-password" maxLength={128} required />
        {twoFactor && <ConfirmFactor />}
        <AccountField id="delete-confirmation" label="Type DELETE to confirm" name="confirmation" autoComplete="off" required maxLength={6} />
      </>}
      <button type="submit" className={`secondary${deleting ? " account-danger-button" : ""}`}>
        {action.busy ? (deleting ? "Deleting account…" : "Logging out…") : deleting ? "Delete my account" : "Log out"}
      </button>
    </fieldset>
    {action.error && <p className="auth-message" role="alert">{action.error}</p>}
  </form>;
}

export default function AccountSecuritySettings({ profile }: { profile: WorkspaceProfileState }) {
  // Keep the exit confirmation when the account-specific form unmounts.
  const sessionId = profile.session.data?.session.id;
  const [exit, setExit] = useState<{ sessionId: string; message: string }>();
  useEffect(() => {
    if (sessionId && exit && exit.sessionId !== sessionId) setExit(undefined);
  }, [sessionId, exit]);
  return <SecurityPanel key={profile.user?.id} profile={profile} exitNotice={exit?.message}
    onExit={(message) => setExit({ sessionId, message })} />;
}

function SecurityPanel({ profile, exitNotice, onExit }: {
  profile: WorkspaceProfileState; exitNotice: string; onExit: (message: string) => void;
}) {
  const [action, setAction] = useState<AccountAction>();
  const [completed, setCompleted] = useState<AccountAction>();
  const status = useRef<HTMLParagraphElement>(null);
  const [notice, setNotice] = useState("");
  const { session } = profile;
  const account = profile.user ? session.data : null;
  const availability = useAccountAvailability();

  useLayoutEffect(() => {
    if (notice || exitNotice) status.current?.scrollIntoView({ block: "nearest" });
  }, [notice, exitNotice, account?.user.id]);

  function finish(message: string) {
    setCompleted(action);
    setNotice(message);
    setAction(undefined);
  }

  function refreshAccount(message: string) {
    finish(message);
    void session.refetch();
  }

  function control(next: AccountAction, label: string, danger = false) {
    return <><button type="button" className={`secondary${danger ? " account-danger-button" : ""}`} aria-haspopup="dialog"
      onClick={() => { setNotice(""); setAction(next); }}>{label}</button>
      {completed === next && notice && <p className="account-result" ref={status} role="status">
        {notice} {next === "email" && <Link href="/settings/sessions">Review sessions</Link>}
      </p>}</>;
  }

  return <main className="appearance-page settings-detail-page workspace-settings-page workspace-detail-page account-settings auth-settings"
    aria-labelledby="account-settings-title" data-page-reload-pending={(session.isPending && !account && !session.error) || undefined}>
    <header className="appearance-heading">
      <h1 id="account-settings-title">Account &amp; Security</h1>
      <p>Manage your email, password, two-factor authentication, and active sessions.</p>
    </header>
    {!account && exitNotice && <p className="account-notice" ref={status} role="status">{exitNotice}</p>}
    {session.error && <p role="alert">Your sign-in could not be checked. <button type="button" className="secondary" onClick={() => void session.refetch()}>Retry</button></p>}
    {(session.isPending || profile.checking) && !session.error && !account && <p role="status">Checking your sign-in…</p>}
    {!session.isPending && !session.error && !profile.checking && !account && <AccountCard id="account-sign-in-card" title="Usebydev account">
      <p>Sign in to manage your password, two-factor authentication, and devices.</p>
      {availability?.failed ? <p role="alert">Couldn’t check email delivery. <button type="button" className="secondary" onClick={availability.retry}>Retry</button></p>
        : availability && !availability.mail && <p>New account verification and password recovery are pending email setup.</p>}
      <div className="account-row-actions workspace-detail-actions">
        <Link className="secondary" href="/login?next=/settings/security">Sign in</Link>
        <Link className="secondary" href="/register?next=/settings/security">Create account</Link>
      </div>
    </AccountCard>}

    {account && <>
      <AccountCard id="account-email-card" title="Email & password">
        <div className="account-row">
          <div><h3>Sign-in email</h3><p>Used to sign in and recover access to your account.</p></div>
          <div className="account-row-actions account-email-actions">
            <span className="account-email-address">{account.user.email}</span>
            {control("email", "Change email")}
          </div>
        </div>
        <div className="account-row">
          <div><h3>Password</h3><p>Changing it signs out your other devices.</p></div>
          {control("password", "Change password")}
        </div>
      </AccountCard>
      <AccountCard id="account-method-card" title="Account created with">
        <div className="account-row">
          <div className="account-method"><Mail size={18} aria-hidden="true" /><div><h3>Email and password</h3><p>{account.user.name}</p></div></div>
          <span className="account-badge account-badge-current">{account.user.platformRole === platformOwnerRole ? "Platform owner"
            : account.user.emailVerified ? "Email verified" : "Email verification pending"}</span>
        </div>
      </AccountCard>
      <AccountCard id="account-authentication-card" title="Two-factor authentication">
        <div className="account-row">
          <div><h3>Authenticator app</h3><p>{account.user.twoFactorEnabled ? "Enabled" : "Add an authenticator code to your next sign-in."}</p></div>
          {control("authentication", account.user.twoFactorEnabled ? "Manage authentication" : "Set up authentication")}
        </div>
      </AccountCard>
      <AccountCard id="account-sessions-card" title="Active sessions">
        <div className="account-row">
          <div className="account-method"><Monitor size={18} aria-hidden="true" /><div><h3>This device</h3><p>Review and sign out other active devices.</p></div></div>
          {control("sessions", "Open sessions")}
        </div>
      </AccountCard>
    </>}

    {account && <AccountCard id="profile-email-card" title="Profile">
      {profile.failed ? <p role="alert">Couldn’t load your profile email.{" "}
        <button type="button" className="secondary" onClick={() => void profile.refresh()}>Retry</button></p>
        : !profile.current ? <p role="status">Loading profile email…</p>
        : <div className="account-row">
        <div><h3>Profile email</h3><p>Private and separate from your sign-in email.</p></div>
        <div className="account-row-actions account-email-actions">
          <span className="account-email-address">{profile.current.details.email || "No email added"}</span>
          {control("profileEmail", "Change profile email")}
        </div>
      </div>}
    </AccountCard>}

    {account && <AccountCard id="account-danger-card" title="Danger zone" danger>
      <p>Account deletion is permanent.</p>
      <div className="account-row">
        <div><h3>Log out of Usebydev</h3><p>End the current session on this device.</p></div>
        {control("logout", "Log out")}
      </div>
      <div className="account-row">
        <div><h3>Delete account</h3><p>Review the confirmation before permanently deleting your account.</p></div>
        {control("deletion", "Review account deletion", true)}
      </div>
    </AccountCard>}

    {action === "authentication" && <TwoFactorDialog session={session} onClose={(message) => finish(message ?? "")} />}
    {action && action !== "authentication" && account && <AccountDialog action={action} onClose={() => setAction(undefined)}>
      {action === "profileEmail" && <ProfileEmailForm profile={profile} onSaved={finish} />}
      {account && (action === "email" || action === "password") &&
        <ChangeCredentials kind={action} email={account.user.email} availability={availability} twoFactor={!!account.user.twoFactorEnabled} onSaved={refreshAccount} />}
      {account && action === "sessions" && <AccountSessions key={account.session.id} current={account.session} />}
      {(action === "logout" || action === "deletion") && <AccountExitForm deleting={action === "deletion"} twoFactor={!!account.user.twoFactorEnabled} onDone={() => {
        setAction(undefined);
        void session.refetch();
        onExit(action === "deletion" ? "Your account was deleted." : "You’re signed out.");
      }} />}
    </AccountDialog>}
  </main>;
}
