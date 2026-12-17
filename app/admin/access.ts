import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { usebydevAuth, workspaceDatabase } from "../auth/server";
import { isPlatformOwner } from "../auth/platform-owner";
import { isAdminDestination } from "./destinations";

export async function requireOwner(destination: string) {
  if (!isAdminDestination(destination)) notFound();
  const auth = await usebydevAuth();
  const database = await workspaceDatabase();
  if (!auth || !database) notFound();
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
  if (!session) redirect("/login?next=" + encodeURIComponent(destination));
  if (!isPlatformOwner(database, session.user.id)) notFound();
  return { database, account: session.user.id, twoFactor: !!session.user.twoFactorEnabled };
}
