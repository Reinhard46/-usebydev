import { useId, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import Link from "next/link";
import { ArrowDown, Clock, CornerDownLeft, ShieldCheck, Volume2 } from "lucide-react";
import { readImage } from "../build/brief-images";
import { TwoFactorDialog } from "./account-security-settings";
import type { ChatPreferences } from "./chat-preferences";
import { normaliseProfile, profileErrors, profileUsername, profileUsernameMode, suggestUsername } from "./profile-details";
import { UsernameTakenError, useUsernameAvailability } from "./use-workspace-profile";
import type { WorkspaceProfileState } from "./use-workspace-profile";
import type { ProfileDetails, ProfileErrors, ProfileSnapshot, UsernameMode } from "./profile-details";
import SettingSwitch from "./setting-switch";
import "./workspace-settings.css";

export type ChatSettings = {
  preferences: ChatPreferences;
  changePreference: (key: keyof ChatPreferences, value: boolean) => void;
};

const chatSettings = {
  showChecks: { label: "Show build checks", icon: ShieldCheck },
  enterToSend: { label: "Press Enter to send", description: "Shift+Enter adds a new line.", icon: CornerDownLeft },
  showTimestamps: { label: "Show timestamps", icon: Clock },
  autoScroll: { label: "Auto-scroll to latest", icon: ArrowDown },
  soundEffects: { label: "Sound effects", icon: Volume2 },
} satisfies Record<keyof ChatPreferences, { label: string; description?: string; icon: typeof Clock }>;

export function ChatPreferenceSwitch({ setting, preferences, changePreference }: ChatSettings & { setting: keyof ChatPreferences }) {
  return <SettingSwitch {...chatSettings[setting]} checked={preferences[setting]} onChange={(checked) => changePreference(setting, checked)} />;
}

export function ProfileAvatar({ profile, className }: { profile: ProfileDetails; className?: string }) {
  const initial = Array.from(profile.firstName.trim() || profile.lastName.trim() || profile.username.trim())[0];
  return <span className={className} aria-hidden="true">
    {profile.photo ? <img className="workspace-avatar-photo" src={profile.photo} alt="" /> : initial?.toLocaleUpperCase() || "U"}
  </span>;
}

const profileFields = [
  { key: "firstName", label: "First name", help: "Your name in the workspace.", autoComplete: "given-name" },
  { key: "lastName", label: "Last name", help: "Your family name.", autoComplete: "family-name" },
] as const;

type TextField = Exclude<keyof ProfileDetails, "photo">;
const textFields: TextField[] = [...profileFields.map(({ key }) => key), "username", "email"];

function sameProfile(a: ProfileDetails, b: ProfileDetails) {
  return a.photo === b.photo && textFields.every(key => a[key] === b[key]);
}

export function WorkspaceProfile({ profile }: { profile: WorkspaceProfileState }) {
  const { session, current, user, checking, failed } = profile;
  const loading = checking || session.isPending;
  return <main className="appearance-page workspace-settings-page workspace-profile-page" aria-labelledby="workspace-profile-title">
    <header className="appearance-heading">
      <h1 id="workspace-profile-title">Profile</h1>
      <p>Manage how you appear in your UseByDev workspace.</p>
    </header>
    {current ? <ProfileEditor key={current.userId} state={profile} current={current} />
      : <section className="appearance-card workspace-profile-card">
        {session.error || (user && failed) ? <>
          <p role="alert">Couldn’t load your profile.</p>
          <button type="button" className="secondary" onClick={() => void (session.error ? session.refetch() : profile.refresh())}>Retry</button>
        </> : loading || user ? <p role="status">Loading your profile…</p> : <>
          <p>Sign in to edit your profile and manage two-factor authentication.</p>
          <Link className="secondary" href="/login?next=/settings/profile">Sign in</Link>
        </>}
      </section>}
  </main>;
}

function ProfileEditor({ state, current }: { state: WorkspaceProfileState; current: ProfileSnapshot }) {
  const { session, user } = state;
  const [authenticating, setAuthenticating] = useState(false);
  const photoFile = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const descriptions = useId();
  const [draft, setDraft] = useState<{ base: ProfileSnapshot; details: ProfileDetails; mode: UsernameMode }>();
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const [saved, setSaved] = useState<number>();
  const base = draft?.base ?? current;
  const raw = draft?.details ?? current.details;
  const mode = draft?.mode ?? profileUsernameMode(base);
  const normalised = normaliseProfile(raw);
  const changed = !sameProfile(normalised, current.details) || mode !== profileUsernameMode(current);
  const conflict = base.revision !== current.revision;
  const values = { ...raw, username: profileUsername(base, raw, mode) };
  const suggested = mode === "firstName" && values.username !== base.details.username;
  const username = mode === "firstName" ? values.username : normalised.username;
  const { result, recheckAfterConflict } = useUsernameAvailability(username === current.details.username ? "" : username);
  const taken = result?.available === false;
  const alternative = taken ? result.suggestion : "";
  const canSave = !readingPhoto && !saving && !conflict && !errors.photo;

  // Keep raw input while typing, but let a newer save replace an equivalent or reverted draft.
  if (conflict && (!changed || (sameProfile(normalised, base.details) && mode === profileUsernameMode(base)))) setDraft(undefined);

  function edit(key: keyof ProfileDetails, value: string, usernameMode: UsernameMode = "custom") {
    setDraft(previous => ({
      base: previous?.base ?? current,
      details: { ...(previous?.details ?? current.details), [key]: value },
      mode: key === "username" ? usernameMode : previous?.mode ?? profileUsernameMode(current),
    }));
    setErrors(previous => ({ ...previous, [key]: undefined }));
    setSaved(undefined);
    setFailure("");
  }

  function reset() {
    setDraft(undefined);
    setEditingEmail(false);
    setErrors({});
    setSaved(undefined);
    setFailure("");
  }

  async function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    const form = event.currentTarget;
    // Include browser autofill even when the browser skipped input events.
    const input = (key: TextField) => form.elements.namedItem(key) as HTMLInputElement;
    const details = { ...values };
    for (const key of textFields) details[key] = input(key).value;
    const submittedMode = details.username === values.username ? mode : "custom";
    details.username = profileUsername(base, details, submittedMode);
    const next = normaliseProfile(details);
    if (sameProfile(next, current.details) && submittedMode === profileUsernameMode(current)) {
      reset();
      return;
    }
    setDraft({ base, mode: submittedMode,
      details: submittedMode === "firstName" ? { ...details, username: base.details.username } : details });
    setSaved(undefined);
    setFailure("");
    const issues = profileErrors(next);
    if (!input("email").validity.valid) issues.email = "Enter a valid email address.";
    setErrors(issues);
    const invalid = textFields.find(key => issues[key] || (key === "username" && taken && next.username === username));
    if (invalid) {
      input(invalid).focus();
      return;
    }
    setSaving(true);
    try {
      const result = await state.save(base, details, submittedMode);
      reset();
      setSaved(result.revision);
    } catch (error) {
      if (error instanceof UsernameTakenError) {
        recheckAfterConflict();
        setFailure(error.message);
      } else setFailure(error instanceof Error ? error.message : "Couldn’t save your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function fieldProps(key: TextField) {
    return {
      name: key, value: values[key], disabled: saving,
      "aria-invalid": Boolean(errors[key]), "aria-describedby": descriptions + "-" + key,
      onChange: (event: ChangeEvent<HTMLInputElement>) => edit(key, event.currentTarget.value),
    };
  }

  function fieldHelp(key: TextField, help: string) {
    return <small id={descriptions + "-" + key} className={errors[key] ? "workspace-profile-error" : undefined}
      role={errors[key] ? "alert" : undefined}>{errors[key] || help}</small>;
  }

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setSaved(undefined);
    setErrors(previous => ({ ...previous, photo: undefined }));
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setErrors(previous => ({ ...previous, photo: "Choose a JPG, PNG or WebP photo up to 10 MB." }));
      return;
    }
    setReadingPhoto(true);
    try {
      const image = await readImage(file, 384);
      edit("photo", image.src);
    } catch {
      setErrors(previous => ({ ...previous, photo: "This photo could not be opened. Try another image." }));
    } finally {
      setReadingPhoto(false);
    }
  }

  return <>
    <form className="workspace-profile-form" aria-label="Profile details" noValidate onSubmit={saveChanges}>
      <section className="appearance-card workspace-profile-card" aria-labelledby="profile-details-title">
        <div className="workspace-profile-card-heading">
          <div>
            <h2 id="profile-details-title">Profile details</h2>
            <p>Save changes to update your account on all devices.</p>
            <p>If you make your profile public in Privacy &amp; Data, only your name is visible.</p>
          </div>
          <div className="workspace-profile-photo-controls">
            <ProfileAvatar profile={values} className="avatar workspace-profile-avatar workspace-profile-preview" />
            <div className="workspace-profile-photo-actions">
              <button type="button" className="secondary" disabled={readingPhoto || saving} onClick={() => photoFile.current?.click()}>
                {readingPhoto ? "Opening photo…" : values.photo ? "Change photo" : "Upload photo"}
              </button>
              {values.photo && <button type="button" className="secondary" disabled={readingPhoto || saving}
                onClick={() => edit("photo", "")}>Remove photo</button>}
              <input ref={photoFile} type="file" aria-label="Profile picture file" accept="image/jpeg,image/png,image/webp" hidden onChange={choosePhoto} />
            </div>
          </div>
        </div>
        {errors.photo && <div className="workspace-profile-photo-actions">
          <span className="workspace-profile-error" role="alert">{errors.photo}</span>
          <button type="button" className="secondary" onClick={() => setErrors(previous => ({ ...previous, photo: undefined }))}>Dismiss</button>
        </div>}
        {profileFields.map(({ key, label, help, autoComplete }) => <label className="workspace-profile-row" key={key}>
          <span>{label}{fieldHelp(key, help)}</span>
          <input type="text" aria-label={label} autoComplete={autoComplete} {...fieldProps(key)} maxLength={80} />
        </label>)}
        <div className="workspace-profile-row">
          <div>
            <label htmlFor={descriptions + "-handle"}>Username</label>
            <small id={descriptions + "-username"} role="status" className={errors.username ? "workspace-profile-error" : undefined}>
              {errors.username || (taken ? "That username is taken." : result && result.available === undefined
                ? "We’ll check availability when you save." : suggested ? "Suggested from your first name."
                : mode === "firstName" ? "Follows your first name." : result?.available ? "Username available." : "Custom username.")}
              {alternative && <> <button type="button" className="workspace-username-action" disabled={saving}
                onClick={() => edit("username", alternative)}>Use @{alternative}</button></>}
              {suggested && !changed && !taken && <> <button type="submit" className="workspace-username-action"
                disabled={!canSave}>Save username</button></>}
              {suggested && base.details.username && <> <button type="button" className="workspace-username-action"
                disabled={saving} onClick={() => edit("username", base.details.username)}>Keep current</button></>}
              {mode === "custom" && suggestUsername(raw) && <> <button type="button" className="workspace-username-action"
                disabled={saving} onClick={() => edit("username", base.details.username, "firstName")}>Use first name</button></>}
            </small>
          </div>
          <div className="workspace-username-field">
            <span aria-hidden="true">@</span>
            <input id={descriptions + "-handle"} type="text" autoComplete="nickname" autoCapitalize="none" spellCheck={false}
              placeholder="username" maxLength={31} {...fieldProps("username")} aria-invalid={Boolean(errors.username) || taken}
              onChange={event => edit("username", event.currentTarget.value.replace(/^@+/, ""))} />
          </div>
        </div>
        <div className="workspace-profile-row workspace-profile-email">
          <div><label htmlFor={descriptions + "-address"}>Profile email</label>{fieldHelp("email", "Private and separate from your sign-in email.")}</div>
          <div className="workspace-profile-email-controls">
            <input ref={emailInput} id={descriptions + "-address"} type="email" autoComplete="email"
              readOnly={!editingEmail} maxLength={254} {...fieldProps("email")} />
            <button type="button" className="secondary" disabled={saving} aria-label="Manage email" onClick={() => {
              setEditingEmail(true);
              emailInput.current?.focus();
            }}>Manage</button>
          </div>
        </div>
        <div className="workspace-profile-row workspace-profile-security">
          <span>Two-factor authentication<small role="status">{user.twoFactorEnabled
            ? "On · Your authenticator app is connected." : "Off · Add an authenticator code at sign-in."}</small></span>
          <button type="button" className="secondary" aria-haspopup="dialog"
            aria-label={user.twoFactorEnabled ? "Manage two-factor authentication" : "Set up two-factor authentication"}
            onClick={() => setAuthenticating(true)}>{user.twoFactorEnabled ? "Manage" : "Set up"}</button>
        </div>
        <div className="workspace-profile-form-actions">
          {conflict ? <p role="alert">Your profile changed elsewhere. Discard your draft to load the latest version.</p>
            : failure ? <p className="workspace-profile-error" role="alert">{failure}</p>
            : saved === current.revision ? <p role="status">Profile saved.</p>
            : changed && <p role="status">{suggested && base.details.username
              ? "Saving will also change your username." : "Unsaved changes"}</p>}
          {changed && <>
            <button type="button" className="secondary" disabled={saving || readingPhoto} onClick={reset}>Discard changes</button>
            <button type="submit" className="secondary" disabled={!canSave || taken}>
              {saving ? "Saving…" : "Save changes"}
            </button>
          </>}
        </div>
      </section>
    </form>
    {authenticating && <TwoFactorDialog session={session} onClose={() => setAuthenticating(false)} />}
  </>;
}
