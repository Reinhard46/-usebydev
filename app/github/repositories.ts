type RecordValue = Record<string, unknown>;
export type GitHubRepository = { name: string; url: string; private: boolean };
type Install = { id: number; name: string };

export type GitHubRepositoryList =
  | Awaited<ReturnType<typeof repositoriesForUser>>
  | { state: "unconfigured" | "disconnected" };

class GitHubRequestError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("GitHub request failed.");
    this.status = status;
  }
}

async function githubPage(token: string, path: string, page: number) {
  const response = await fetch(`https://api.github.com${path}?per_page=100&page=${page}`, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2026-03-10" },
  });
  if (!response.ok) throw new GitHubRequestError(response.status);
  return { data: await response.json() as RecordValue, more: /rel="next"/.test(response.headers.get("Link") ?? "") };
}

function readInstallation(value: RecordValue): Install[] {
  const account = value.account as RecordValue | undefined;
  if (!Number.isSafeInteger(value.id) || typeof account?.login !== "string"
    || value.suspended_at || value.repository_selection !== "selected") return [];
  return [{ id: value.id as number, name: account.login }];
}

function readRepository(value: RecordValue): GitHubRepository[] {
  const name = value.full_name;
  if (typeof name !== "string" || !/^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(name)
    || name.endsWith("/.") || name.endsWith("/..")) return [];
  return [{ name, url: `https://github.com/${name}`, private: value.private === true }];
}

export async function repositoriesForUser(token: string, selected: string | undefined, page: number) {
  try {
    const installations: Install[] = [];
    let installationPage = 1;
    let moreInstallations: boolean;
    do {
      const list = await githubPage(token, "/user/installations", installationPage++);
      if (Array.isArray(list.data.installations)) installations.push(...list.data.installations.flatMap(readInstallation));
      moreInstallations = list.more;
    } while (moreInstallations);
    const installation = installations.find(({ id }) => String(id) === selected) ?? installations[0];
    if (!installation) return { state: "install" } as const;

    const list = await githubPage(token, `/user/installations/${installation.id}/repositories`, page);
    const repositories = Array.isArray(list.data.repositories) ? list.data.repositories.flatMap(readRepository) : [];
    return { state: "ready", installations, installation, repositories, more: list.more } as const;
  } catch (error) {
    return { state: error instanceof GitHubRequestError && error.status === 401 ? "expired" : "error" } as const;
  }
}
