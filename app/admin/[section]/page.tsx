import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import type { DatabaseSync } from "node:sqlite";
import { requireOwner } from "../access";
import AdminShell from "../admin-shell";
import { isAdminSection, sectionLabels, projectsPath, deploymentsPath, keysPath } from "../destinations";
import { platformOwnerRole } from "../../auth/platform-role";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Section = keyof typeof sectionLabels;
type Summary = {
  description: string;
  counts?: [string, number | null][];
  links: [string, string][];
};

// Only aggregate counts are shown here. The shared owner check runs before
// we read any data. Account settings links stay scoped to the signed-in user.
function summary(section: Section, database: DatabaseSync): Summary {
  function count(sql: string, ...params: string[]): number | null {
    try {
      const row = database.prepare(sql).get(...params);
      return typeof row?.total === "number" ? row.total : null;
    } catch {
      // A new installation may not have initialized every feature yet.
      return null;
    }
  }
  const verified = () => count('SELECT count(*) AS total FROM "user" WHERE emailVerified = 1');
  const projects = () => count("SELECT count(*) AS total FROM studio_sites");
  const backups = () => count("SELECT count(*) AS total FROM studio_backups");
  switch (section) {
    case "users-teams": return {
      description: "Verified accounts and project memberships across the platform.",
      counts: [["Verified accounts", verified()], ["Project memberships", count("SELECT count(*) AS total FROM studio_members")]],
      links: [["View projects",projectsPath],["Manage your team","/settings/team"]],
    };
    case "support": return {
      description: "Support requests across the platform. Open your support inbox to follow up.",
      counts: [["Total tickets",count("SELECT count(*) AS total FROM usebydev_support_ticket")]],
      links: [["Open support inbox","/settings/support"]],
    };
    case "database": return {
      description: "Records in the platform database.",
      counts: [["Verified accounts",verified()],["Projects",projects()],["Project backups",backups()]],
      links: [["View projects",projectsPath],["System health","/admin/system-health"]],
    };
    case "backups": return {
      description: "Saved project backups across the platform.",
      counts: [["Project backups",backups()]],
      links: [["View projects",projectsPath]],
    };
    case "system-health": return {
      description: "Provider status reflects the most recent connection check. Open Deployments to see site health.",
      counts: [
        ["Configured providers", count("SELECT count(*) AS total FROM provider_connection WHERE sealed IS NOT NULL")],
        ["Last check passed",count("SELECT count(*) AS total FROM provider_connection WHERE sealed IS NOT NULL AND healthy = 1")],
      ],
      links: [["Check providers",keysPath],["View deployments",deploymentsPath]],
    };
    case "billing-usage": return {
      description: "Billing details and usage are available in your account settings.",
      links: [["View your billing and usage","/settings/billing"],["Manage payment provider",keysPath+"?provider=stripe"]],
    };
    case "plans-credits": return {
      description: "View the plan and credit balance for your own account.",
      links: [["View your plan and credits","/settings/plans"]],
    };
    case "roles-access": return {
      description: "Only verified platform owners can open the admin dashboard.",
      counts: [["Verified owners",count('SELECT count(*) AS total FROM "user" WHERE emailVerified = 1 AND platformRole = ?',platformOwnerRole)]],
      links: [["Account security","/settings/security"],["Users & teams","/admin/users-teams"]],
    };
    case "sessions": return {
      description: "Unexpired sessions across the platform. Manage your own devices in account settings.",
      counts: [["Active sessions",count("SELECT count(*) AS total FROM session WHERE julianday(expiresAt) > julianday('now')")]],
      links: [["Manage your sessions","/settings/sessions"]],
    };
    case "audit-log": return {
      description: "Recorded account events across the platform. Review your own activity in account settings.",
      counts: [["Recorded events",count("SELECT count(*) AS total FROM usebydev_account_audit")]],
      links: [["View your audit log","/settings/audit"]],
    };
  }
}

export default async function OwnerSection({ params }: { params: Promise<{section:string}> }) {
  const { section } = await params;
  if (!isAdminSection(section)) notFound();
  const { database } = await requireOwner("/admin/" + section);
  const label = sectionLabels[section];
  const { description, counts, links } = summary(section,database);
  return <AdminShell current={label}>
    <main className="owner-overview">
      <h1>{label}</h1>
      <p className="owner-description">{description}</p>
      {counts && <dl>{counts.map(([caption,value]) => <div key={caption}>
        <dt>{caption}</dt><dd>{value === null ? "Unavailable" : value.toLocaleString("en-GB")}</dd>
      </div>)}</dl>}
      {links.map(([title,href]) => <Link key={href} href={href} prefetch={false} className="owner-keys-link">
        <strong>{title}</strong><ArrowRight size={18} aria-hidden/>
      </Link>)}
    </main>
  </AdminShell>;
}
