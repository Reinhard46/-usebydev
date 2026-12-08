"use client";

import { createAuthClient } from "better-auth/react";
import { emailOTPClient, twoFactorClient } from "better-auth/client/plugins";
import type { Session, User } from "better-auth";

export const authClient = createAuthClient({ plugins: [emailOTPClient(), twoFactorClient()] });

export type AccountSession = { user: User & { twoFactorEnabled?: boolean; platformRole?: string }; session: Session };

export function useAccountSession() {
  const { data, ...result } = authClient.useSession();
  return { ...result, data: data as AccountSession | null };
}
