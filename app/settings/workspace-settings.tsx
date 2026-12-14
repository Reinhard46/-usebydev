import { useEffect, useId, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { ArrowDown, ChevronRight, Clock, CornerDownLeft, ShieldCheck, Volume2 } from "lucide-react";
import { readBriefImage } from "../build/brief-images";
import type { ChatPreferences } from "./chat-preferences";
import { addWorkspaceNotice } from "../build/workspace-notices";
import { saveProfile as storeProfile } from "./profile-details";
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

export function WorkspaceChatPreferences({ chat }: { chat: ChatSettings }) {
  const details = useRef<HTMLDetailsElement>(null);
  const settings = Object.keys(chatSettings) as (keyof ChatPreferences)[];

  useEffect(() => {
    function openFromLink() {
      const panel = details.current;
      if (panel && window.location.hash === `#${panel.id}`) {
        panel.open = true;
        panel.scrollIntoView({ block: "nearest" });
      }
    }

    openFromLink();
    window.addEventListener("hashchange", openFromLink);
    return () => window.removeEventListener("hashchange", openFromLink);
  }, []);

  return <details ref={details} id="chat-preferences" className="workspace-chat-preferences">
    <summary>
      <h2><ChevronRight size={16} aria-hidden="true" />Project chat preferences</h2>
    </summary>
    <div className="appearance-card workspace-settings-switches">
      {settings.map((setting) => <ChatPreferenceSwitch key={setting} setting={setting} {...chat} />)}
    </div>
  </details>;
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

export function WorkspaceProfile({ profile, onProfileSaved, onOpenSecurity }: {
  profile: ProfileDetails;
  onProfileSaved: (profile: ProfileDetails) => void;
  onOpenSecurity: () => void;
}) {
  const photoFile = useRef<HTMLInputElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const fieldDescriptions = useId();
  const [edits, setEdits] = useState<Partial<ProfileDetails>>({});
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [profileFeedback, setProfileFeedback] = useState("");
  const [profileError, setProfileError] = useState("");
  const [editingEmail, setEditingEmail] = useState(false);
  const draft = { ...profile, ...edits };
  const hasChanges = (Object.keys(edits) as Array<keyof ProfileDetails>).some((key) => edits[key] !== profile[key]);

  function editProfile(key: keyof ProfileDetails, value: string) {
    setEdits((current) => ({ ...current, [key]: value }));
    if (key === "photo") setPhotoError("");
    setProfileFeedback("");
    setProfileError("");
  }

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setProfileFeedback("");
    setPhotoError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setPhotoError("Choose a JPG, PNG, or WebP photo up to 10 MB.");
      return;
    }
    setReadingPhoto(true);
    try {
      const image = await readBriefImage(file);
      editProfile("photo", image.src);
    } catch {
      setPhotoError("This photo could not be opened. Try another image.");
    } finally {
      setReadingPhoto(false);
    }
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readingPhoto || !hasChanges) return;
    const next = {
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim(),
      username: draft.username.trim().replace(/^@/, "").toLowerCase(),
      email: draft.email.trim(),
      photo: draft.photo,
    };
    try {
      storeProfile(next);
      addWorkspaceNotice({ topic: "account", title: "Workspace profile saved" });
      onProfileSaved(next);
      setEdits({});
      setEditingEmail(false);
      setProfileError("");
      setProfileFeedback("Profile saved.");
    } catch {
      setProfileError("Your browser could not save this profile. Check that browser storage is available.");
    }
  }

  return <main className="appearance-page workspace-settings-page workspace-profile-page" aria-labelledby="workspace-profile-title">
    <header className="appearance-heading">
      <h1 id="workspace-profile-title">Profile</h1>
      <p>Manage how you appear in your Usebydev workspace.</p>
    </header>
    <form className="workspace-profile-form" aria-label="Profile details" onSubmit={saveProfile}>
      <section className="appearance-card workspace-profile-card" aria-labelledby="public-profile-title">
        <div className="workspace-profile-card-heading">
          <div>
            <h2 id="public-profile-title">Public profile</h2>
            <p>Your workspace profile is saved in this browser.</p>
          </div>
          <div className="workspace-profile-photo-controls">
            <ProfileAvatar profile={draft} className="avatar workspace-profile-avatar workspace-profile-preview" />
            <div className="workspace-profile-photo-actions">
              <button type="button" className="secondary" disabled={readingPhoto} onClick={() => photoFile.current?.click()}>{readingPhoto ? "Opening photo…" : draft.photo ? "Change photo" : "Upload photo"}</button>
              {draft.photo && <button type="button" className="secondary" disabled={readingPhoto} onClick={() => editProfile("photo", "")}>Remove photo</button>}
              <input ref={photoFile} type="file" aria-label="Profile picture file" accept="image/jpeg,image/png,image/webp" hidden onChange={(event) => void choosePhoto(event)} />
            </div>
          </div>
        </div>
        {photoError && <p className="workspace-profile-error" role="alert">{photoError}</p>}
        {profileFields.map(({ key, label, help, autoComplete }) => <label className="workspace-profile-row" key={key}>
          <span>{label}<small id={`${fieldDescriptions}-${key}`} aria-hidden="true">{help}</small></span>
          <input type="text" autoComplete={autoComplete} value={draft[key]} aria-describedby={`${fieldDescriptions}-${key}`}
            placeholder={key === "username" ? "@username" : undefined}
            maxLength={key === "username" ? 31 : 80} pattern={key === "username" ? "@?[A-Za-z0-9_\\-]{3,30}" : undefined}
            title={key === "username" ? "Use 3 to 30 letters, numbers, underscores, or hyphens." : undefined}
            onChange={(event) => editProfile(key, event.currentTarget.value)} />
        </label>)}
        <div className="workspace-profile-row workspace-profile-email">
          <div><label htmlFor={`${fieldDescriptions}-email`}>Email</label><small id={`${fieldDescriptions}-email-help`}>Private to this browser.</small></div>
          <div className="workspace-profile-email-controls">
            <input ref={emailInput} id={`${fieldDescriptions}-email`} type="email" autoComplete="email" aria-describedby={`${fieldDescriptions}-email-help`}
              readOnly={!editingEmail} maxLength={254} value={draft.email} onChange={(event) => editProfile("email", event.currentTarget.value)} />
            <button type="button" className="secondary" aria-label="Manage email" onClick={() => {
              setEditingEmail(true);
              emailInput.current?.focus();
            }}>Manage</button>
          </div>
        </div>
        <details className="workspace-profile-security">
          <summary className="workspace-profile-row" aria-label="Manage two-factor authentication">
            <span>Two-factor authentication<small>Add a second step when signing in.</small></span>
            <span className="secondary workspace-profile-security-action" aria-hidden="true">Manage</span>
          </summary>
          <p>Set up an authenticator app for your signed-in account.</p>
          <button type="button" className="secondary" onClick={onOpenSecurity}>Open Account &amp; Security</button>
        </details>
      </section>
      <div className="workspace-profile-form-actions">
        {profileFeedback && <p role="status">{profileFeedback}</p>}
        {profileError && <p className="workspace-profile-error" role="alert">{profileError}</p>}
        <button type="submit" className="secondary" disabled={!hasChanges || readingPhoto}>Save profile</button>
      </div>
    </form>
  </main>;
}
