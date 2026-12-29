import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Problem } from "../connections/store";
import { parseWebsiteFiles } from "../projects/website-code-data";
import { githubRepository } from "./repository-url";
import { repositoriesForUser } from "./repositories";

export type Destination = {
  id: number; name: string; private: boolean; branch: string;
  base: string; head: string; initial: boolean;
};

const refresh = () => new Problem("The repository changed. Review the latest files again.", 409);
const choose = () => new Problem("Reconnect GitHub and grant access to this repository using Only select repositories.", 403);

async function selectedRepo(token: string, url: string) {
  const first = await repositoriesForUser(token, undefined, 1);
  if (first.state !== "ready") throw choose();
  const owner = new URL(url).pathname.split("/")[1].toLowerCase();
  const installation = first.installations.find(entry => entry.name.toLowerCase() === owner);
  if (!installation) throw choose();
  for (let page = 1; ; page++) {
    const list = page === 1 && first.installation.id === installation.id ? first :
      await repositoriesForUser(token, String(installation.id), page);
    if (list.state !== "ready" || list.installation.id !== installation.id) throw choose();
    if (list.repositories.some(repo => repo.url.toLowerCase() === url.toLowerCase())) return;
    if (!list.more) throw choose();
  }
}

export function websiteBundle(raw: unknown) {
  const files = parseWebsiteFiles(raw);
  if (!files?.length || files.some(file => file.path.split("/").some(part =>
    !/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(part) || part.endsWith("."))))
    throw new Problem("Check your website files and save your changes before pushing.", 400);
  return files;
}

export function repositoryClient(token: string, repository: unknown, project: string, signal: AbortSignal) {
  const url = githubRepository(repository);
  if (!url || !/^[a-zA-Z0-9_-]{1,128}$/.test(project)) throw choose();
  const name = new URL(url).pathname.slice(1);
  const endpoint = "https://api.github.com/repos/" + name;
  const branch = "usebydev-" + project.toLowerCase();

  async function api(path: string, method = "GET", body?: object, optional = false) {
    const result = await fetch(endpoint + path, {
      method, signal, cache: "no-store", redirect: "error",
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    if (optional && result.status === 404) return undefined;
    if (result.status === 409 || result.status === 422) throw refresh();
    if (result.status === 401 || result.status === 404) throw choose();
    if (result.status === 403) throw new Problem("Check GitHub write access, branch rules and API limits.", 403);
    if (!result.ok) throw new Problem("GitHub could not finish this request. Review the branch before retrying.", 502);
    return result.json();
  }

  async function preview(): Promise<Destination> {
    await selectedRepo(token, url!);
    const repo = await api("");
    if (!Number.isSafeInteger(repo.id) || repo.full_name?.toLowerCase() !== name.toLowerCase() ||
      typeof repo.private !== "boolean" || repo.archived || repo.disabled || repo.permissions?.push === false) throw choose();
    if (repo.default_branch === branch) throw new Problem("The project branch is the default branch. Choose another repository.",409);
    const branches = await api("/branches?per_page=1");
    if (!Array.isArray(branches)) throw refresh();
    const initial = !branches.length;
    const ref = !initial && await api("/git/ref/heads/" + branch, "GET", undefined, true);
    const head = ref ? ref.object.sha : "";
    const base = initial ? "" : head || (await api("/git/ref/heads/" + repo.default_branch.split("/").map(encodeURIComponent).join("/"))).object.sha;
    if (!initial && !/^[a-f0-9]{40}$/.test(base)) throw refresh();
    return { id: repo.id, name: repo.full_name, private: repo.private, branch, base, head, initial };
  }

  async function push(expected: Destination, raw: unknown) {
    const files = websiteBundle(raw);
    const target = await preview();
    if (!expected || (Object.keys(target) as (keyof Destination)[]).some(k => target[k] !== expected[k])) throw refresh();
    let base = target.base;
    if (target.initial) {
      // GitHub cannot create a branch until the repository has its first commit.
      const init = await api("/contents/README.md", "PUT", {
        message: "Initialize repository for UseByDev",
        content: Buffer.from("Website files are on the " + branch + " branch.\n").toString("base64"),
      });
      base = init.commit.sha;
    }
    const parent = await api("/git/commits/" + base);
    const tree = [];
    for (const file of files) {
      const entry = { path: file.path, mode: "100644", type: "blob" };
      if ("text" in file) tree.push({ ...entry, content: file.text });
      else {
        // websiteBundle validates both embedded raster images and bundled paths.
        const content = file.asset.startsWith("data:image/")
          ? file.asset.slice(file.asset.indexOf(",") + 1)
          : (await readFile(join(process.cwd(), "public", file.asset))).toString("base64");
        const blob = await api("/git/blobs", "POST", { content, encoding: "base64" });
        tree.push({ ...entry, sha: blob.sha });
      }
    }
    const updated = await api("/git/trees", "POST", { base_tree: parent.tree.sha, tree });
    const changed = updated.sha !== parent.tree.sha;
    const sha = changed ? (await api("/git/commits", "POST", {
      message: "Update website from UseByDev", tree: updated.sha, parents: [base],
    })).sha : base;
    if (!target.head) await api("/git/refs", "POST", { ref: "refs/heads/" + branch, sha });
    else if (changed) await api("/git/refs/heads/" + branch, "PATCH", { sha, force: false });
    // Verify the branch independently of the write response. Never force or silently retry a push.
    const verified = await api("/git/ref/heads/" + branch, "GET", undefined, true);
    if (!/^[a-f0-9]{40}$/.test(sha) || verified?.object?.sha !== sha)
      throw new Problem("Could not verify the new GitHub commit. Check the project branch before retrying.",409);
    return { changed, branch, commit: sha, url: url + "/tree/" + branch };
  }

  return { preview, push };
}
