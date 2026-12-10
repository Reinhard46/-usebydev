import Link from "next/link";
import { notFound } from "next/navigation";
import { publicProfile, searchPublicProfiles } from "../../auth/server";
import "../../settings/privacy-settings.css";

export const dynamic = "force-dynamic";

export default async function PeoplePage({ params, searchParams }: {
  params: Promise<{ profile?: string[] }>;
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { profile } = await params;
  if (profile) {
    const [id] = profile;
    if (profile.length !== 1 || !/^[a-f0-9-]{36}$/.test(id)) notFound();
    const person = await publicProfile(id);
    if (!person) notFound();
    return <main className="appearance-page privacy-directory">
      <Link href="/people">Public profiles</Link>
      <section className="appearance-card"><h1>{person.name}</h1><p>Usebydev public profile</p></section>
    </main>;
  }

  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 80) : "";
  const people = query ? await searchPublicProfiles(query) : [];
  return <main className="appearance-page privacy-directory">
    <Link href="/settings/privacy">Privacy &amp; Data</Link>
    <section className="appearance-card">
      <h1>Public profiles</h1>
      <form className="privacy-directory-search" role="search">
        <label htmlFor="profile-search">Find a profile by display name</label>
        <div><input id="profile-search" name="q" type="search" maxLength={80} defaultValue={query} required />
          <button className="secondary" type="submit">Search</button></div>
      </form>
      {query && (people.length ? <ul>{people.map(({ id, name }) => <li key={id}>
        <Link href={`/people/${id}`} prefetch={false}>{name}</Link>
      </li>)}</ul> : <p>No matching public profiles.</p>)}
    </section>
  </main>;
}
