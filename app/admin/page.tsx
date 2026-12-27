import { TestBilling } from "./test-billing";
import { buildMetrics } from "../api/build/metrics";
import Link from "next/link";
import { ArrowRight, FolderOpen, Rocket, KeyRound, MonitorSmartphone, Users } from "lucide-react";
import { requireOwner } from "./access";
import AdminShell from "./admin-shell";
import { deploymentsPath, keysPath, overviewPath, projectsPath } from "./destinations";

export const metadata = { title: "Overview · UseByDev Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  const { database, account } = await requireOwner(overviewPath);
  // Only aggregate counts. Do not read any account details or decrypt provider keys.
  const counts = database.prepare(`
    SELECT
      (SELECT count(*) FROM "user" WHERE emailVerified = 1) AS verified,
      (SELECT count(*) FROM session WHERE julianday(expiresAt) > julianday('now')) AS active,
      (SELECT count(*) FROM provider_connection WHERE sealed IS NOT NULL) AS configured
  `).get()!;
  const metrics = buildMetrics(database);
  const stats = [
    { label: "Verified users", value: counts.verified, icon: Users },
    { label: "Active sessions", value: counts.active, icon: MonitorSmartphone },
    { label: "Configured providers", value: counts.configured, icon: KeyRound },
  ];
  return <AdminShell current="Overview">
    <main className="owner-overview">
      <h1>Overview</h1>
      <dl>
        {stats.map(({ label, value, icon: Icon }) => <div key={label}>
          <dt><Icon size={16} aria-hidden />{label}</dt>
          <dd>{Number(value).toLocaleString("en-GB")}</dd>
        </div>)}
      </dl>
       <section aria-label="AI Build usage" className="owner-build-metrics">
         <h2>AI Build today <small>UTC</small></h2>
         {metrics ? <>
           <p>{metrics.finished.toLocaleString()} requests finished · {metrics.errors.toLocaleString()} failed
             {metrics.measured > 0 && <> · {metrics.tokens.toLocaleString()} tokens across {metrics.measured} measured requests</>}</p>
           <p>{metrics.estimate === null ? "Cost unavailable for one or more requests. Check usage and model rates."
             : "Estimated API cost " + new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 }).format(metrics.estimate)}</p>
         </> : <p>No Build requests recorded today.</p>}
       </section>
      {process.env.USEBYDEV_STRIPE_TEST_PRICE && <TestBilling account={account} />}
      <Link href={projectsPath} prefetch={false} className="owner-keys-link">
        <FolderOpen size={20} aria-hidden />
        <span><strong>Projects</strong><span>Search projects and check deployment status.</span></span>
        <ArrowRight size={18} aria-hidden />
      </Link>
      <Link href={deploymentsPath} prefetch={false} className="owner-keys-link">
        <Rocket size={20} aria-hidden />
        <span><strong>Deployments</strong><span>Review published sites and failed releases.</span></span>
        <ArrowRight size={18} aria-hidden />
      </Link>
      <Link href={keysPath} prefetch={false} className="owner-keys-link">
        <KeyRound size={20} aria-hidden />
        <span><strong>API Keys</strong><span>Manage Senditto, OpenAI and Stripe connections.</span></span>
        <ArrowRight size={18} aria-hidden />
      </Link>
    </main>
  </AdminShell>;
}
