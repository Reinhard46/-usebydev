import type { ReactNode } from "react";
import ProjectScope from "../build/project-scope";

export default function Layout({ children }: { children: ReactNode }) {
  return <ProjectScope>{children}</ProjectScope>;
}
