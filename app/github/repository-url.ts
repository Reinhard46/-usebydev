export function githubRepository(value: unknown) {
  if (typeof value !== "string") return;
  const match = /^https:\/\/github\.com\/([a-z\d][a-z\d-]*)\/([a-z\d_.-]+)\/?$/i.exec(value.trim());
  if (!match || match[2] === "." || match[2] === "..") return;
  return `https://github.com/${match[1]}/${match[2]}`;
}

export const repositoryChanged = "usebydev:repository-changed";

export function sameRepository(left: string | undefined, right: string | undefined) {
  return left === right || (!!githubRepository(left) && githubRepository(left)?.toLowerCase() === githubRepository(right)?.toLowerCase());
}

export function changeRepository<T extends { repository?: string }>(project: T, expected: string | undefined, next: string | undefined) {
  if (project.repository !== expected) return "conflict" as const;
  const repository = githubRepository(next);
  if (next !== undefined && !repository) return "invalid" as const;
  if (sameRepository(project.repository, repository)) return "unchanged" as const;
  return { ...project, repository };
}

export function restoreRepository<T extends { repository?: string }>(project: T) {
  if (project.repository === undefined) return project;
  return { ...project, repository: githubRepository(project.repository) };
}
