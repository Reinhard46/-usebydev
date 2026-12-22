import { usebydevAuth } from "../auth/server";

export async function githubActor(headers: Headers) {
  const auth = await usebydevAuth();
  const session = await auth?.api.getSession({ headers, query: { disableCookieCache: true } });
  if (session?.user.emailVerified) return { id: session.user.id, session: session.session.id };
}
