import Image from "next/image";
import Link from "next/link";
import { ChevronRight, FolderOpen, KeyRound, LayoutGrid, ShieldCheck } from "lucide-react";
import { keysPath, overviewPath, projectsPath } from "./destinations";
import "./admin.css";

const sections = [
  { label: "Overview", path: overviewPath, icon: LayoutGrid },
  { label: "Projects", path: projectsPath, icon: FolderOpen },
  { label: "API Keys", path: keysPath, icon: KeyRound },
] as const;

export default function AdminShell({ current, children }: {
  current: typeof sections[number]["label"];
  children: React.ReactNode;
}) {
  return <div className="owner-console">
    <aside>
      <div className="owner-brand">
        <Image src="/favicon.svg" width={32} height={32} alt="" />
        <span>Use<span>By</span><b>Dev</b></span>
      </div>
      <nav aria-label="Admin">
        {sections.map(({ label, path, icon: Icon }) =>
          <Link key={path} href={path} prefetch={false} aria-current={current === label ? "page" : undefined}>
            <Icon size={18} aria-hidden />{label}
          </Link>
        )}
      </nav>
    </aside>
    <div className="owner-content">
      <header>
        <span>Admin</span><ChevronRight size={15} aria-hidden /><strong>{current}</strong>
        <span className="owner-badge"><ShieldCheck size={16} aria-hidden />Platform owner</span>
      </header>
      {children}
    </div>
  </div>;
}
