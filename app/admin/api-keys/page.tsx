import { isProvider } from "../../connections/types";
import { requireOwner } from "../access";
import AdminShell from "../admin-shell";
import { keysPath } from "../destinations";
import ApiKeys from "./api-keys";

export const metadata = { title: "API Keys · UseByDev Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminKeysPage({
  searchParams,
}: {
  searchParams: Promise<{ provider?: string | string[] }>;
}) {
  const { provider } = await searchParams;
  const initialProvider = isProvider(provider) ? provider : null;
  const { account, twoFactor } = await requireOwner(keysPath + (initialProvider ? "?provider=" + initialProvider : ""));
  return <AdminShell current="API Keys">
    <ApiKeys key={account} account={account} twoFactor={twoFactor} initialProvider={initialProvider} />
  </AdminShell>;
}
