import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProjectPreview from "../../projects/[id]/project-preview";
import { siteDescription, siteTitle } from "../../projects/site-content";
import WebsiteFrame from "../../projects/website-frame";
import { loadPublishedSite } from "../../projects/site-publication";
import "../../projects/[id]/project.css";

type PublishedPageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PublishedPageProps): Promise<Metadata> {
  const { id } = await params;
  const publication = await loadPublishedSite(id);
  const robots = { index: false, follow: false };
  if (!publication) return { title: "Website unavailable", robots };

  const title = siteTitle(publication.site);
  const description = siteDescription(publication.site).slice(0, 250);
  return {
    title,
    description,
    robots,
    icons: publication.favicon ? { icon: { url: publication.favicon, type: "image/png" } } : undefined,
    openGraph: { type: "website", title, description },
    twitter: { card: "summary", title, description },
  };
}

export default async function PublishedWebsite({ params }: PublishedPageProps) {
  const { id } = await params;
  const publication = await loadPublishedSite(id);
  if (!publication) notFound();
  return <main data-publication={id} className="standalone-project-preview">
    {publication.files ? <WebsiteFrame files={publication.files} /> : <ProjectPreview site={publication.site} standalone />}
  </main>;
}
