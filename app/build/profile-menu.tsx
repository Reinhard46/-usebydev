"use client";

import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ShieldCheck, UserRound } from "lucide-react";
import { emptyProfile } from "../settings/profile-details";
import type { WorkspaceProfileState } from "../settings/use-workspace-profile";
import { ProfileAvatar } from "../settings/workspace-settings";
import "./profile-menu.css";

export default function ProfileMenu({ profile: state, usage, onOpen, onProfileSettings, onSecurity }: {
  profile: WorkspaceProfileState;
  usage?: ReactNode;
  onOpen: () => void;
  onProfileSettings: () => void;
  onSecurity: () => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const { user } = state;
  const profile = state.current?.details ?? emptyProfile;
  const displayName = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  const handle = profile.username ? `@${profile.username}` : "";
  const avatar = user && !displayName && !handle ? { ...profile, firstName: user.name ?? "" } : profile;

  useLayoutEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });

    function dismissOutside(event: Event) {
      if (root.current && !event.composedPath().includes(root.current)) setOpen(false);
    }

    function dismissWithEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || panel.current?.querySelector("dialog[open]")) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    }

    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("focusin", dismissOutside);
    window.addEventListener("keydown", dismissWithEscape, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("focusin", dismissOutside);
      window.removeEventListener("keydown", dismissWithEscape, true);
    };
  }, [open]);

  function closeWithFocus() {
    setOpen(false);
    if (panel.current && (document.activeElement === document.body || root.current?.contains(document.activeElement))) {
      trigger.current?.focus({ preventScroll: true });
    }
  }

  return <div ref={root} className="profile-menu" data-tooltip-disabled>
    <button ref={trigger} type="button" className="icon-button avatar" aria-label="Profile"
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => {
        if (open) setOpen(false);
        else {
          onOpen();
          setOpen(true);
        }
      }}>
      <ProfileAvatar profile={avatar} className="header-avatar-content" />
    </button>
    {/* Keep the usage subscription active for low-allowance notices while the menu is closed. */}
    {(open || usage) && <div ref={panel} id={id} hidden={!open} className="popover profile-menu-panel" role="region" aria-label="Profile" tabIndex={-1}>
      <div className="profile-menu-identity">
        <ProfileAvatar profile={avatar} className="avatar workspace-profile-avatar" />
        <div>
          <strong>{displayName || user?.name || "You"}</strong>
          {handle && <p>{handle}</p>}
          <p>{user?.email || "Local workspace"}</p>
        </div>
      </div>
      <div className="profile-menu-actions">
        {usage}
        <button type="button" className="profile-menu-action" onClick={() => { closeWithFocus(); onProfileSettings(); }}>
          <UserRound size={17} aria-hidden="true" />Profile settings
        </button>
        <button type="button" className="profile-menu-action" onClick={() => { closeWithFocus(); onSecurity(); }}>
          <ShieldCheck size={17} aria-hidden="true" />Account &amp; Security
        </button>
      </div>
      {user ? <form className="profile-menu-account" method="post" action="/api/auth/sign-out">
        <button type="submit" className="profile-menu-action profile-menu-sign-out">
          <ArrowLeft size={17} aria-hidden="true" />Sign out
        </button>
      </form> : <a className="profile-menu-action" href="/login?next=/settings/profile">Sign in</a>}
    </div>}
  </div>;
}
