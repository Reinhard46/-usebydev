// Read-only public checks. Never log response bodies, redirects or credentials.
import { pathToFileURL } from "node:url";

export async function readiness(origin) {
  async function get(path) {
    return fetch(origin + path, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(8000) });
  }
  const service = await get("/api/auth/availability");
  const state = service.ok ? await service.json() : {};
  const checks = [
    ["Authentication configured", state?.configured === true],
    ["Account email configured", state?.mail === true],
  ];
  const login = await get("/login");
  checks.push(["Login page available", login.status === 200]);
  checks.push(["Login framing restricted", login.headers.get("content-security-policy")?.includes("frame-ancestors 'self'") === true]);
  await login.body?.cancel();
  const build = await get("/build");
  const destination = new URL(build.headers.get("location") ?? "/", origin);
  checks.push(["Signed-out Build redirects to login", build.status === 307 && destination.origin === origin && destination.pathname === "/login"]);
  checks.push(["Private responses prevent caching", build.headers.get("cache-control")?.includes("no-store") === true]);
  await build.body?.cancel();
  if (origin.startsWith("https://")) {
    checks.push(["HTTPS enforcement", /(?:^|;)\s*max-age=[1-9]\d*/i.test(login.headers.get("strict-transport-security") ?? "")]);
  }
  return checks;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const checks = await readiness("https://usebydev.com");
    for (const [name, ok] of checks) console.log(ok ? "PASS" : "CHECK", name);
    if (!checks.every(([, ok]) => ok)) process.exitCode = 1;
  } catch {
    console.error("Could not verify the public account pages.");
    process.exitCode = 1;
  }
}
