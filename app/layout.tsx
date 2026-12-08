import type { Metadata } from "next";
import "@fontsource-variable/inter";
import { restoreAppearanceScript } from "./build/appearance-preferences";
import AppFormValidation from "./ui/app-form-validation";
import { showPageReloadScript } from "./ui/page-reload";
import PageSkeleton from "./ui/page-skeleton";
import "./globals.css";

export const metadata: Metadata = {
  title: "Build · usebydev.com",
  description: "Your workspace for building websites and apps.",
  icons: { icon: { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" } },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning>
    <head>
      <script dangerouslySetInnerHTML={{ __html: restoreAppearanceScript }} />
      <script dangerouslySetInnerHTML={{ __html: showPageReloadScript }} />
    </head>
    <body>
      <PageSkeleton documentLoading />
      {children}
      <AppFormValidation />
    </body>
  </html>;
}
