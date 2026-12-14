import Link from "next/link";
import {
  BookOpen, BookOpenCheck, CodeXml, Cookie, CreditCard, Database, Download, FileText,
  Globe, Headphones, Layers, Lock, Plug, Rocket, Scale, ScrollText, Server, ShieldCheck,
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

type ReaderLink = { label: string; href: string; icon: LucideIcon };

const gettingStarted = { label: "Getting started", href: "/settings/support#start-a-project", icon: Rocket };
const builder = { label: "The builder", href: "/build", icon: CodeXml };
const phonePreview = { label: "Preview on a phone", href: "/settings/support#preview-on-a-phone", icon: Smartphone };
const privacy = { label: "Privacy & Data", href: "/settings/privacy", icon: ShieldCheck };
const support = { label: "Contact Support", href: "/settings/support", icon: Headphones };

const workspaceGroups = [
  { label: "Start here", links: [
    { label: "About Usebydev", href: "/settings/about", icon: BookOpen },
    gettingStarted,
    { label: "Your account", href: "/settings/profile", icon: UserRound },
  ] },
  { label: "Build", links: [
    builder,
    { label: "Knowledge & skills", href: "/settings/knowledge", icon: BookOpenCheck },
    { label: settingsPageLabels.stacks, href: "/settings/stacks", icon: Layers },
    { label: "Websites", href: "/settings/support#publish-a-website", icon: Globe },
    { label: "Native apps", href: "/settings/deployment#mobile-credentials-title", icon: Smartphone },
    phonePreview,
    { label: "Team", href: "/settings/team", icon: Users },
    { label: "Connectors", href: "/settings/connectors", icon: Plug },
    { label: "Project database", href: "/settings/support#project-database", icon: Database },
    { label: "Project backups", href: "/settings/support#restore-a-backup", icon: Download },
  ] },
  { label: "Account & help", links: [
    { label: "Account & Security", href: "/settings/security", icon: Lock },
    privacy,
    { label: "Domains", href: "/settings/support#project-domains", icon: Globe },
    { label: "Billing & Usage", href: "/settings/billing", icon: CreditCard },
    support,
  ] },
] satisfies { label: string; links: ReaderLink[] }[];

const documents = legalDocumentIds.map((id) => ({
  label: legalDocumentTitles[id], href: legalDocumentHref(id), icon: documentIcons[id],
}));
const legalSettings = { label: "Legal & Terms", href: "/settings/legal", icon: ScrollText };
const quickLinks = [gettingStarted, builder, phonePreview, privacy, legalSettings, support];

export const readerSearchLinks = [
  ...documents, legalSettings, ...workspaceGroups.flatMap(({ links }) => links),
].map(({ label, href }) => ({ label, href }));

function NavigationGroup({ label, links, current }: { label: string; links: ReaderLink[]; current?: string }) {
  return <nav className="legal-nav-group" aria-label={label}>
    <p className="legal-panel-label">{label}</p>
    <ul className="legal-nav-list">
      {links.map(({ label, href, icon: Icon }) => <li key={href}>
        <Link href={href} prefetch={false} aria-current={href === current ? "page" : undefined}>
          <span className="legal-nav-icon"><Icon size={16} aria-hidden="true" /></span>
          <span>{label}</span>
        </Link>
      </li>)}
    </ul>
  </nav>;
}

export function ReaderNavigation({ current }: { current: LegalDocumentId }) {
  return <>
    {workspaceGroups.map(({ label, links }) => <NavigationGroup key={label} label={label} links={links} />)}
    <NavigationGroup label="Legal documents" links={documents} current={legalDocumentHref(current)} />
  </>;
}

export function ReaderRelatedLinks({ current }: { current: LegalDocumentId }) {
  return <>
    <NavigationGroup label="Quick links" links={quickLinks} />
    <NavigationGroup label="Related documents" links={documents.filter(({ href }) => href !== legalDocumentHref(current))} />
  </>;
}
