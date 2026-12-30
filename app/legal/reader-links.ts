import { workspaceTopics } from "../help/workspace-topics";

// The document reader is also available before sign-in. Keep public destinations
// consistent across the sidebar, search results and links inside document text.
const publicDestinations: ReadonlyMap<string, string> = new Map([
  ["/build", "/#idea"],
  ["/build#build-projects", "/#projects"],
  ["/settings/about", "/about"],
  ["/settings/profile", "/help#account-help"],
  ["/settings/knowledge", "/help#knowledge"],
  ["/settings/skills", "/help#skills"],
  ["/settings/stacks", "/help#build-defaults"],
  ["/settings/team", "/help#team"],
  ["/settings/source-control", "/help#source-control"],
  ["/settings/privacy#project-backups", "/help#restore-a-backup"],
  ["/settings/security", "/help#account-security"],
  ["/settings/sessions", "/help#account-security"],
  ["/settings/privacy", "/help#privacy"],
  ["/settings/privacy#cookie-preferences", "/legal/cookie-policy#cookie-preferences"],
  ["/settings/billing", "/help#billing"],
  ["/settings/support", "/help#contact"],
  ["/settings/support#privacy-contact", "/help#contact"],
  ["/settings/legal", "/legal"],
]);

export function readerHref(href: string, workspace: boolean) {
  if (workspace && href.startsWith("/help#") && workspaceTopics.includes(href.slice(6))) {
    return "/settings/support" + href.slice("/help".length);
  }
  return workspace ? href : publicDestinations.get(href) ?? href;
}
