import { readerHref } from "./reader-links";
import Link from "next/link";
import {
  BookOpen, BookOpenCheck, CodeXml, Cookie, CreditCard, Download, FileText, GitBranch,
  FolderOpen, Globe, Headphones, Layers, Lock, Rocket, Scale, ScrollText, Server, ShieldCheck, WandSparkles,
  Smartphone, UserRound, Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { legalDocumentHref, legalDocumentIds, legalDocumentTitles } from "../settings/legal-data";
import type { LegalDocumentId } from "../settings/legal-data";
import { settingsPageLabels } from "../settings/settings-pages";

export const documentIcons = {
  terms: ScrollText,
  privacy: ShieldCheck,
  cookies: Cookie,
  dpa: FileText,
  subprocessors: Server,
  licenses: Scale,
};

type ReaderLink = { label: string; href: string; icon: LucideIcon; keywords?: string };

const gettingStarted = { label: "Getting started", href: "/help#start-a-project", icon: Rocket };
const builder = { label: "The builder", href: "/build", icon: CodeXml };
const phonePreview = { label: "Preview on a phone", href: "/help#preview-on-a-phone", icon: Smartphone };
const privacy = { label: "Privacy & Data", href: "/settings/privacy", icon: ShieldCheck };
const support = { label: "Contact Support", href: "/settings/support", icon: Headphones };

const workspaceGroups = [
  { label: "Start here", links: [
    { label: "About UseByDev", href: "/settings/about", icon: BookOpen },
    gettingStarted,
    { label: "Your account", href: "/settings/profile", icon: UserRound, keywords: "profile" },
  ] },
  { label: "Build", links: [
    builder,
    { label: "My projects", href: "/build#build-projects", icon: FolderOpen, keywords: "my projects explore projects" },
    { label: "Knowledge", href: "/settings/knowledge", icon: BookOpenCheck },
    { label: "Skills", href: "/settings/skills", icon: WandSparkles },
    { label: settingsPageLabels.stacks, href: "/settings/stacks", icon: Layers },
    { label: "Websites", href: "/help#publish-a-website", icon: Globe },
    { label: "Native apps", href: "/help#native-apps", icon: Smartphone, keywords: "iOS Android mobile" },
    phonePreview,
    { label: "Team", href: "/settings/team", icon: Users },
    { label: settingsPageLabels["source-control"], href: "/settings/source-control", icon: GitBranch, keywords: "GitHub repository" },
    { label: "Project backups", href: "/settings/privacy#project-backups", icon: Download, keywords: "restore export" },
  ] },
  { label: "Account & help", links: [
    { label: "Account & Security", href: "/settings/security", icon: Lock },
    privacy,
    { label: "Domains", href: "/help#project-domains", icon: Globe },
    { label: "Billing & Usage", href: "/settings/billing", icon: CreditCard },
    support,
  ] },
] satisfies { label: string; links: ReaderLink[] }[];

const documents = legalDocumentIds.map((id) => ({
  label: legalDocumentTitles[id], href: legalDocumentHref(id), icon: documentIcons[id],
}));
const legalSettings = { label: "Legal & Terms", href: "/settings/legal", icon: ScrollText };
const quickLinks = [gettingStarted, builder, phonePreview, privacy, legalSettings, support];

function destination({ href, label, keywords }: ReaderLink, workspace: boolean) {
  return {
    href: readerHref(href, workspace),
    keywords,
    label: !workspace && href === "/build#build-projects" ? "Explore projects" : label,
  };
}

export function readerSearchLinks(workspace: boolean) {
  return [...documents, legalSettings, ...workspaceGroups.flatMap(({ links }) => links)]
    .map(link => destination(link, workspace));
}

function NavigationGroup({ label, links, current, workspace }: {
  label: string; links: ReaderLink[]; current?: string; workspace: boolean;
}) {
  return <nav className="legal-nav-group" aria-label={label}>
    <p className="legal-panel-label">{label}</p>
    <ul className="legal-nav-list">
      {links.map(link => {
        const { label, href } = destination(link, workspace);
        const Icon = link.icon;
        const content = <>
          <span className="legal-nav-icon"><Icon size={16} aria-hidden="true" /></span>
          <span>{label}</span>
        </>;
        return <li key={href}>
          {/* The target must see the fragment on its first render, before account data arrives. */}
          {workspace && !href.includes("#")
            ? <Link href={href} prefetch={false} aria-current={href === current ? "page" : undefined}>{content}</Link>
            : <a href={href} aria-current={href === current ? "page" : undefined}>{content}</a>}
        </li>;
      })}
    </ul>
  </nav>;
}

type NavigationProps = { current: LegalDocumentId; workspace: boolean };

export function ReaderNavigation({ current, workspace }: NavigationProps) {
  return <>
    {workspaceGroups.map(({ label, links }) => <NavigationGroup key={label} label={label} links={links} workspace={workspace} />)}
    <NavigationGroup label="Legal documents" links={documents} current={legalDocumentHref(current)} workspace={workspace} />
  </>;
}

export function ReaderRelatedLinks({ current, workspace }: NavigationProps) {
  return <>
    <NavigationGroup label="Quick links" links={quickLinks} workspace={workspace} />
    <NavigationGroup label="Related documents" links={documents.filter(({ href }) => href !== legalDocumentHref(current))} workspace={workspace} />
  </>;
}
