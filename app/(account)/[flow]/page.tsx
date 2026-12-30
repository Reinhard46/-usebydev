import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import AuthScreen from "../../auth/auth-screen";
import { authFlows, isAuthFlow } from "../../auth/flow-labels";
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
  return <main className="auth-screen">
    <section className="auth-screen-card" aria-labelledby="auth-screen-title">
      <Link className="auth-screen-brand" href="/">
        <Image src="/favicon.svg" alt="" width={34} height={34} />usebydev.com
        {flow === "login" && <span>Home</span>}
      </Link>
      <h1 id="auth-screen-title">{title}</h1>
      <p>{description}</p>
      <AuthScreen flow={flow} />
    </section>
  </main>;
}
