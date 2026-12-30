# UseByDev account access

The Next.js web app uses Better Auth and the existing SQLite account database. The user role is `member`. The admin role is `platform-owner` and requires a verified email. Registration and profile updates cannot set this field. Manage owner assignments only through trusted server administration. Confirm an existing verified owner can sign in before rollout.

## Where the checks run

- `proxy.ts` checks the database session before serving the workspace, project, settings, credential-change and admin pages. Guests are sent to login. Members receive a 404 on owner pages. A failed session check cannot unlock the editor.
- `app/build/project-scope.tsx` opens browser storage for the verified account only. An unavailable check gives the informational About and Plans views an empty store. Signed-out users do not fall back to a guest project.
- API handlers enforce identity and permissions independently of navigation. Build, Studio and GitHub require a verified account for user operations. Admin requests check the current role in the database. The publishing API requires an owner session or the existing separately configured server-to-server publishing credential.
- Public sites, published pages, legal pages and public profile views remain accessible. Private workspace URLs require login, including preview URLs under `/projects`. The root path currently serves the builder, so it also requires login.
- Existing browser drafts stay on the device. Browser storage is not a secure vault. Test the transition for users who still have guest drafts before deployment. Never assign those drafts to a new account automatically on a shared computer.

## Server routes

The catch-all handler in `app/api/auth/[...all]/route.ts` serves the following paths under `/api/auth`. Use the same-origin web client. Credentials belong in POST bodies only.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/availability` | Reports whether auth, mail and Google are configured. |
| POST | `/sign-up/email` | Creates a member and sends a verification code. Passwords must be 12 to 128 characters. Better Auth salts and hashes them with scrypt. |
| POST | `/email-otp/send-verification-otp`, `/email-otp/verify-email` | Resends or verifies the email code. Codes are stored hashed, expire after 10 minutes and allow five attempts. |
| POST | `/sign-in/email` | Validates the password and verification status. Enrolled accounts also need the second factor. |
| POST | `/two-factor/verify-totp`, `/two-factor/verify-backup-code` | Completes the second-factor challenge. |
| POST | `/sign-in/social` | Starts Google sign-in when configured. |
| GET | `/callback/google` | Completes the Google authorization flow. |
| GET | `/get-session` | Reads current account and session metadata. |
| POST | `/sign-out` | Revokes the session and clears the browser cookie. |
| POST | `/request-password-reset`, `/reset-password` | Requests a one-time email link and submits a replacement password. |
| POST | `/email-otp/request-password-reset`, `/email-otp/reset-password` | Alternative recovery by email code. |

The web routes are `/register`, `/verify-email`, `/login`, `/two-factor`, `/forgot-password`, `/reset-password`, `/change-email` and `/change-password`. The reset link carries its temporary value in the URL fragment. The form removes the fragment and keeps the value in memory. Reopen the original email link after a page refresh. Links expire after 15 minutes. Successful recovery revokes previous sessions and invalidates outstanding recovery links and codes.

Sessions use an opaque HttpOnly, SameSite=Lax cookie with Secure on the production HTTPS origin. Better Auth checks the server-side session and can renew its 14-day lifetime after a day of activity. Sensitive operations use a 15-minute freshness window where required by Better Auth. Cookie caching is disabled. The browser does not need JWTs or a refresh-token store.

The database-backed IP limit for email login is 10 attempts per minute. The independent per-address limit is also 10 per minute. Sign-up allows five attempts per address per five minutes. Both recovery methods share four requests per address per ten minutes. The address buckets use a keyed digest. The server returns HTTP 429 when throttled.

## Storage and setup

[auth-schema.sql](./auth-schema.sql) records the seven core tables and their indexes from a clean database. `app/auth/server.ts` runs Better Auth migrations and initializes the application tables. Keep the database and its backups outside the public directory. Do not run the reference DDL on a live database.

1. Preserve the existing `USEBYDEV_AUTH_SECRET` in the server secret manager. A new installation requires a high-entropy value of at least 32 characters. Set `USEBYDEV_AUTH_URL` to the canonical HTTPS origin with no trailing slash. Keep `USEBYDEV_AUTH_DATABASE` on persistent private storage.
2. Configure the existing account mail sender or `USEBYDEV_AUTH_FROM` and `USEBYDEV_SMTP_URL`. Confirm inbox delivery and monitor delivery failures separately. Recovery requests return the same response for matching and missing accounts.
3. For optional Google sign-in, configure a Google web OAuth client. Register `https://usebydev.com/api/auth/callback/google` exactly. Set `USEBYDEV_GOOGLE_CLIENT_ID` and `USEBYDEV_GOOGLE_CLIENT_SECRET` on the server. Both are required for the button. Google tokens are encrypted. Automatic account linking is disabled. Existing email users should continue using their original login. Owners and users with two-factor protection must use their password and any enrolled second factor.
4. Configure the trusted reverse proxy to overwrite inbound forwarding headers with the real client address, forward the canonical origin, enforce HTTPS, limit request sizes and prevent direct public access to the application port. Redact sensitive headers, bodies and OAuth query values in proxy and application logging. Disable caching of private routes.

## Release checks

Before shipping changes to sign-in, sessions, permissions, page routing or protected API handlers, run the production build and regression checks in an isolated checkout with development dependencies and Chrome installed.

```sh
npm ci
npm run build
node --test tests/*.test.mjs
npm run test:workspace
```

Use `npm run test:auth` for the shorter account suite. The browser tests create temporary accounts, a loopback mail server and an isolated database. The workspace suite signs in first, then checks the editor and nearby settings with fixtures. Never use production credentials or customer data in these tests.

Back up the account database and verify restoration before the first deployment. Check a member and an owner on staging, including login, second factor, password recovery, immediate revocation, a direct project link, denied admin requests, public pages, mail delivery and the full Google consent and callback flow when enabled. After deployment, repeat the relevant smoke checks and record any untested paths. A passing UI check alone does not establish that the server rejects unauthorized requests.

### Release checks for account access

Before promoting a release, run the production build, the unit tests and `npm run test:workspace` against isolated data. The browser suite checks separate users with the same project ID, stale writes, owner permission changes, device revocation, password recovery, login throttling and the missing-mail state. It uses test mail and only verifies the Google authorization redirect.

1. Confirm that a verified platform owner can log in and has a second factor and recovery method set up. Back up the database before migration. Keep the existing server secret and the configured public origin stable.
2. Configure SMTP as described above, or open Admin → API Keys → Senditto. Connect a verified sender, use **Send test email**, confirm receipt and enable **Use for account email**. The sender must be enabled for account delivery. A successful connection alone does not enable it.
3. Run `npm run check:auth` to read the public status, login page and signed-out Build response on usebydev.com. It sends no credentials and does not follow redirects. A failed check exits with a nonzero status. Mail configuration alone cannot confirm inbox delivery. A previous release may lack the new route and header checks.
4. On a staging deployment and again after release, use a dedicated test account to confirm real verification and recovery mail arrives, old sessions stop working after reset, and the editor reopens the correct projects. Test the full Google callback if enabled. Verify that the edge proxy overwrites forwarded client addresses and never caches private responses. Keep personal drafts on trusted browser profiles only. Account-scoped browser storage is accessible to anyone with control of that profile.
5. If sign-in or recovery fails, pause the rollout and keep the known working release available. Check configuration, delivery status and the database migration before retrying. Never paste credentials, sign-in links or codes into support messages.
