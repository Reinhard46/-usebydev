import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { accountConfig, googleAuthConfig } from "../../auth/config";
import { mailAvailable } from "../../auth/server";
import AuthScreen from "../../auth/auth-screen";
import { authFlows, isAuthFlow } from "../../auth/flow-labels";
import { publicFont } from "../../home/public-font";
import Home from "../../home/home";
import "../../auth/auth.css";

type Props = { params: Promise<{ flow: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(authFlows).map((flow) => ({ flow }));
}

export async function generateMetadata({ params }: Props) {
  const { flow } = await params;
  if (!isAuthFlow(flow)) notFound();
  return { title: `${authFlows[flow].title} · usebydev.com`, robots: { index: false, follow: false } };
}

export default async function AccountPage({ params }: Props) {
  const { flow } = await params;
  if (!isAuthFlow(flow)) notFound();
  const { title, description } = authFlows[flow];
  const isPublic = flow !== "change-password" && flow !== "change-email";
  // Render the appropriate public form on the first paint, including direct recovery links.
  await connection();
  const configured = Boolean(accountConfig());
  const initial = isPublic ? {
    configured, mail: configured && await mailAvailable(), google: configured && Boolean(googleAuthConfig()),
  } : undefined;
  if (flow === "forgot-password" && initial) return <Home recovery={initial} />;
  return <main className={isPublic ? `auth-screen public-account ${publicFont.variable}` : "auth-screen"}>
    <section className="auth-screen-card" aria-labelledby="auth-screen-title">
      <Link className="auth-screen-brand" href="/">
        <Image src="/favicon.svg" alt="" width={34} height={34} />usebydev.com
        {flow === "login" && <span>Home</span>}
      </Link>
      <h1 id="auth-screen-title">{title}</h1>
      <p>{description}</p>
      <AuthScreen flow={flow} initial={initial} />
    </section>
  </main>;
}
