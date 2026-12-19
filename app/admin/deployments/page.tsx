import { requireOwner } from "../access";
import AdminShell from "../admin-shell";
import { deploymentsPath } from "../destinations";
import OwnerDeployments from "./owner-deployments";

export const metadata = { title: "Deployments · UseByDev Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminDeploymentsPage() {
  const { account } = await requireOwner(deploymentsPath);
  return <AdminShell current="Deployments">
    <main className="owner-deployments">
      <OwnerDeployments key={account} account={account} />
    </main>
  </AdminShell>;
}
