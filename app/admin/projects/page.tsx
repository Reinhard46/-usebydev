import { requireOwner } from "../access";
import AdminShell from "../admin-shell";
import { projectsPath } from "../destinations";
import Projects from "./projects";

export const metadata = { title: "Projects · UseByDev Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminProjectsPage() {
  const { account } = await requireOwner(projectsPath);
  return <AdminShell current="Projects">
    <main className="owner-projects">
      <h1>Projects</h1>
      <Projects key={account} account={account} />
    </main>
  </AdminShell>;
}
