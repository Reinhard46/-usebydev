export function githubRepository(value: unknown) {
  if (typeof value !== "string") return;
  const match = /^https:\/\/github\.com\/([a-z\d][a-z\d-]*)\/([a-z\d_.-]+)\/?$/i.exec(value.trim());
  if (!match || match[2] === "." || match[2] === "..") return;
  return `https://github.com/${match[1]}/${match[2]}`;
}
