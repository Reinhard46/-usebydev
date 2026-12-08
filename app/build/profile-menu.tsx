"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ShieldCheck, UserRound } from "lucide-react";
import { useAccountSession } from "../auth/client";
import type { ProfileDetails } from "../settings/profile-details";
import { ProfileAvatar } from "../settings/workspace-settings";
import "./profile-menu.css";

export default function ProfileMenu({ profile, onOpen, onProfileSettings, onSecurity }: {
  profile: ProfileDetails;
  onOpen: () => void;
  onProfileSettings: () => void;
  onSecurity: () => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const user = useAccountSession().data?.user;
  const localName = [profile.firstName, profile.lastName].filter(Boolean).join(" ");
  const localHandle = profile.username ? `@${profile.username}` : "";
  const avatar = user && !localName && !localHandle ? { ...profile, firstName: user.name } : profile;

  useLayoutEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });

    function dismissOutside(event: Event) {
      if (root.current && !event.composedPath().includes(root.current)) setOpen(false);
    }

    function dismissWithEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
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
    {open && <div ref={panel} id={id} className="popover profile-menu-panel" role="region" aria-label="Profile" tabIndex={-1}>
      <div className="profile-menu-identity">
        <ProfileAvatar profile={avatar} className="avatar workspace-profile-avatar" />
        <div>
          <strong>{user?.name || localName || localHandle || "You"}</strong>
          <p>{user?.email || (localName && localHandle) || "Local workspace"}</p>
        </div>
      </div>
      <div className="profile-menu-actions">
        <button type="button" className="profile-menu-action" onClick={() => { closeWithFocus(); onProfileSettings(); }}>
          <UserRound size={17} aria-hidden="true" />Profile settings
        </button>
        <button type="button" className="profile-menu-action" onClick={() => { closeWithFocus(); onSecurity(); }}>
          <ShieldCheck size={17} aria-hidden="true" />Account &amp; Security
        </button>
      </div>
      <form className="profile-menu-account" method="post" action="/api/auth/sign-out">
        <button type="submit" className="profile-menu-action profile-menu-sign-out">
          <ArrowLeft size={17} aria-hidden="true" />Sign out
        </button>
      </form>
    </div>}
  </div>;
}
