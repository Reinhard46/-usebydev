export function accountConfig() {
  const secret = process.env.USEBYDEV_AUTH_SECRET;
  const baseURL = process.env.USEBYDEV_AUTH_URL;
  if (!secret || secret.length < 32 || !baseURL) return;
  try {
    const site = new URL(baseURL);
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(site.hostname);
    if ((!local && site.protocol !== "https:") || baseURL !== site.origin) return;
    return { secret, baseURL, local };
  } catch {
    return;
  }
}

export function accountMailConfig() {
  const from = process.env.USEBYDEV_AUTH_FROM;
  const smtpURL = process.env.USEBYDEV_SMTP_URL;
  if (!from || !smtpURL) return;
  try {
    const url = new URL(smtpURL);
    if (!["smtp:", "smtps:"].includes(url.protocol)) return;
    const local = accountConfig()?.local && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
    return {
      from,
      host: url.hostname,
      port: Number(url.port || (url.protocol === "smtps:" ? 465 : 587)),
      secure: url.protocol === "smtps:",
      requireTLS: !local && url.protocol !== "smtps:",
      auth: url.username ? { user: decodeURIComponent(url.username), pass: decodeURIComponent(url.password) } : undefined,
    };
  } catch {
    return;
  }
}

// Imported only by the server. The browser receives a boolean, never provider credentials.
export function googleAuthConfig() {
  const clientId = process.env.USEBYDEV_GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.USEBYDEV_GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return;
  return { clientId, clientSecret, disableIdTokenSignIn: true, requireEmailVerification: true };
}
