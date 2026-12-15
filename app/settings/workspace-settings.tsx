import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { ChangeEvent, FocusEvent, KeyboardEvent } from "react";
import Link from "next/link";
import { ArrowDown, Clock, CornerDownLeft, ShieldCheck, Volume2 } from "lucide-react";
import { useAccountSession } from "../auth/client";
import { readBriefImage } from "../build/brief-images";
import { TwoFactorDialog } from "./account-security-settings";
import type { ChatPreferences } from "./chat-preferences";
import { loadProfile, saveProfile } from "./profile-details";
import type { ProfileDetails } from "./profile-details";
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
  { key: "firstName", label: "First name", help: "The name used in your workspace profile.", autoComplete: "given-name" },
  { key: "lastName", label: "Last name", help: "Your family name.", autoComplete: "family-name" },
  { key: "username", label: "Username", help: "Your handle in the profile menu.", autoComplete: "username" },
] as const;

type TextField = Exclude<keyof ProfileDetails, "photo">;

function fieldValue(key: TextField, input: HTMLInputElement) {
  const value = input.value.trim();
  return key === "username" ? value.replace(/^@/, "").toLowerCase() : value;
}

export function WorkspaceProfile({ profile, onProfileSaved }: {
  profile: ProfileDetails;
  onProfileSaved: (profile: ProfileDetails) => void;
}) {
  const session = useAccountSession();
  const user = session.data?.user;
  const [authenticatingUser, setAuthenticatingUser] = useState<string>();
  const authenticationStatus = session.error ? "Couldn’t check your sign-in."
    : session.isPending ? "Checking your sign-in…"
    : !user ? "Sign in to set up or manage an authenticator app."
    : user.twoFactorEnabled ? "On · Your authenticator app is connected." : "Off · Add an authenticator code at sign-in.";
  const photoFile = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const fieldDescriptions = useId();
  const [edits, setEdits] = useState<Partial<Record<TextField, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<keyof ProfileDetails, string>>>({});
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const draft = { ...profile, ...edits };

  function saveField(key: keyof ProfileDetails, value: string) {
    // A photo may finish processing after other fields have been saved.
    const current = loadProfile();
    if (current[key] !== value) {
      const next = { ...current, [key]: value };
      try {
        saveProfile(next);
      } catch {
        setErrors((previous) => ({ ...previous, [key]: "Couldn’t save this change. Check your browser storage and try again." }));
        return false;
      }
      onProfileSaved(next);
    }
    setErrors((previous) => previous[key] ? { ...previous, [key]: undefined } : previous);
    return true;
  }

  // Keep the raw text while typing so trimming and handle formatting don't move the caret.
  const savePending = useEffectEvent(() => {
    for (const key of Object.keys(edits) as TextField[]) {
      const input = form.current?.elements.namedItem(key);
      if (input instanceof HTMLInputElement && input.validity.valid) saveField(key, fieldValue(key, input));
    }
  });

  useEffect(() => {
    if (!Object.keys(edits).length) return;
    const flush = () => savePending();
    const timer = window.setTimeout(flush, 500);
    window.addEventListener("pagehide", flush);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", flush);
    };
  }, [edits]);

  function finishField(key: TextField, input: HTMLInputElement) {
    if (key === "email" && input.validity.valid) setEditingEmail(false);
    if (edits[key] === undefined) return;
    if (!input.validity.valid) {
      const message = key === "email" ? "Enter a valid email address." : input.title;
      setErrors((previous) => ({ ...previous, [key]: message }));
      return;
    }
    if (saveField(key, fieldValue(key, input))) {
      setEdits((previous) => {
        const next = { ...previous };
        delete next[key];
        return next;
      });
    }
  }

  function fieldProps(key: TextField) {
    return {
      name: key,
      value: draft[key],
      "aria-invalid": Boolean(errors[key]),
      "aria-describedby": fieldDescriptions + "-" + key,
      onChange: (event: ChangeEvent<HTMLInputElement>) => {
        const value = event.currentTarget.value;
        setEdits((previous) => ({ ...previous, [key]: value }));
        setErrors((previous) => ({ ...previous, [key]: undefined }));
      },
      onBlur: (event: FocusEvent<HTMLInputElement>) => finishField(key, event.currentTarget),
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      },
    };
  }

  function fieldHelp(key: TextField, help: string) {
    return <small id={fieldDescriptions + "-" + key} className={errors[key] ? "workspace-profile-error" : undefined}
      role={errors[key] ? "alert" : undefined}>{errors[key] || help}</small>;
  }

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setErrors((previous) => ({ ...previous, photo: undefined }));
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setErrors((previous) => ({ ...previous, photo: "Choose a JPG, PNG, or WebP photo up to 10 MB." }));
      return;
    }
    setReadingPhoto(true);
    try {
      const image = await readBriefImage(file);
      saveField("photo", image.src);
    } catch {
      setErrors((previous) => ({ ...previous, photo: "This photo could not be opened. Try another image." }));
    } finally {
      setReadingPhoto(false);
    }
  }

  return <main className="appearance-page workspace-settings-page workspace-profile-page" aria-labelledby="workspace-profile-title">
    <header className="appearance-heading">
      <h1 id="workspace-profile-title">Profile</h1>
      <p>Manage how you appear in your Usebydev workspace.</p>
    </header>
    <form ref={form} className="workspace-profile-form" aria-label="Profile details" noValidate onSubmit={(event) => event.preventDefault()}>
      <section className="appearance-card workspace-profile-card" aria-labelledby="public-profile-title">
        <div className="workspace-profile-card-heading">
          <div>
            <h2 id="public-profile-title">Public profile</h2>
            <p>Changes are saved automatically in this browser.</p>
          </div>
          <div className="workspace-profile-photo-controls">
            <ProfileAvatar profile={draft} className="avatar workspace-profile-avatar workspace-profile-preview" />
            <div className="workspace-profile-photo-actions">
              <button type="button" className="secondary" disabled={readingPhoto} onClick={() => photoFile.current?.click()}>{readingPhoto ? "Opening photo…" : draft.photo ? "Change photo" : "Upload photo"}</button>
              {draft.photo && <button type="button" className="secondary" disabled={readingPhoto} onClick={() => saveField("photo", "")}>Remove photo</button>}
              <input ref={photoFile} type="file" aria-label="Profile picture file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => void choosePhoto(event)} />
            </div>
          </div>
        </div>
        {errors.photo && <p className="workspace-profile-error" role="alert">{errors.photo}</p>}
        {profileFields.map(({ key, label, help, autoComplete }) => <label className="workspace-profile-row" key={key}>
          <span>{label}{fieldHelp(key, help)}</span>
          <input type="text" aria-label={label} autoComplete={autoComplete} {...fieldProps(key)}
            placeholder={key === "username" ? "@username" : undefined}
            maxLength={key === "username" ? 31 : 80} pattern={key === "username" ? "@?[A-Za-z0-9_\\-]{3,30}" : undefined}
            title={key === "username" ? "Use 3 to 30 letters, numbers, underscores, or hyphens." : undefined} />
        </label>)}
        <div className="workspace-profile-row workspace-profile-email">
          <div><label htmlFor={`${fieldDescriptions}-address`}>Email</label>{fieldHelp("email", "Private to this browser.")}</div>
          <div className="workspace-profile-email-controls">
            <input ref={emailInput} id={`${fieldDescriptions}-address`} type="email" autoComplete="email"
              readOnly={!editingEmail} maxLength={254} {...fieldProps("email")} />
            <button type="button" className="secondary" aria-label="Manage email" onClick={() => {
              setEditingEmail(true);
              emailInput.current?.focus();
            }}>Manage</button>
          </div>
        </div>
        <div className="workspace-profile-row workspace-profile-security">
          <span>Two-factor authentication<small role="status">{authenticationStatus}</small></span>
          {session.error ? <button type="button" className="secondary" onClick={() => void session.refetch()}>Retry</button>
            : session.isPending ? null
            : user ? <button type="button" className="secondary" aria-haspopup="dialog"
              aria-label={user.twoFactorEnabled ? "Manage two-factor authentication" : "Set up two-factor authentication"}
              onClick={() => setAuthenticatingUser(user.id)}>{user.twoFactorEnabled ? "Manage" : "Set up"}</button>
            : <Link className="secondary" href="/login?next=/settings/profile">Sign in</Link>}
        </div>
      </section>
    </form>
    {user && authenticatingUser === user.id && <TwoFactorDialog session={session} onClose={() => setAuthenticatingUser(undefined)} />}
  </main>;
}
