import { AdminNavigationState } from "./admin-shell";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import dbIcon from "./admin-db.svg";

export const metadata: Metadata = {
  icons: { icon: { url: dbIcon.src, type: "image/svg+xml", sizes: "any" } },
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminNavigationState>{children}</AdminNavigationState>;
}
