export const cookiePolicy = {
  version: "2026-12-10",
  text: `## 1. Where this policy applies
This policy covers the Usebydev workspace. A cookie is a small record your browser can send back to a website. Local storage keeps information in the browser for later visits, while session storage holds information for the current tab.

## 2. What Usebydev stores on your device
Sign-in, two-factor authentication, and a GitHub connection you request use cookies to complete those actions securely. Usebydev also stores cookie choices, saved projects, and workspace preferences in the browser.

| Cookie or storage | What it does | How long it lasts |
| --- | --- | --- |
| \`__Secure-better-auth.session_token\` and \`__Secure-better-auth.dont_remember\` | Keep you signed in and respect your choice to leave Remember me unticked. | The remembered session token lasts up to 14 days from sign-in or its latest renewal, unless you sign out or revoke the session sooner. With Remember me off, these cookies are limited to the browser session. |
| \`__Secure-better-auth.two_factor\` | Keeps track of a sign-in while you complete the two-factor check. | Up to 10 minutes. |
| \`usebydev-github-attempt-*\` | Completes a GitHub connection securely when you choose to link it. | Up to 10 minutes. |
| \`__Host-usebydev-github\` | Keeps the connection available while you choose and link a repository. | Up to 8 hours. |
| \`usebydev.cookie-preferences\` (local storage) | Saves your choices, the time you saved them, and the version of the preference format. | Optional choices are treated as expired after 180 days. The record, including a saved sale or sharing opt-out, can stay in this browser until you replace or clear it. |
| Workspace local storage | Keeps projects and drafts, display and editor settings, and workspace history such as notifications and publishing activity. | Until Usebydev replaces or removes the entry, or you clear the site's data. |
| Workspace session storage | Carries information such as a pending sign-in email or a temporary builder conversation between screens in the same tab. | Normally until the tab closes, or sooner if Usebydev clears the entry. |

## 3. Optional categories
- **Functional** records your choice about optional storage that remembers preferences.
- **Analytics** records your choice about optional usage measurement.
- **Marketing** records your choice about optional campaign measurement and marketing.

The workspace currently uses no analytics or marketing trackers. The three switches record your choices. The workspace features listed in the table use their own browser storage independently of these switches.

## 4. How to change your choices
Open Settings, go to Privacy & Data, and select Manage cookies. Choose Reject non-essential to switch off optional categories, Accept all to allow them subject to your opt-out, or set each switch and select Save preferences. Individual switch changes take effect when you save them. Cookie preferences are managed separately from Terms of Service acceptance.

## 5. Global Privacy Control
If Usebydev detects Global Privacy Control in your browser, the preferences panel treats the sale or sharing opt-out as on and the Marketing preference as off. You can also set the opt-out yourself in Manage cookies. While the signal is active, it takes priority over the saved choices in that browser.

## 6. Clearing browser data and contacting us
You can clear or block site data in your browser settings. Clearing it can sign you out and remove local projects and drafts. Use Project backups in Privacy & Data to save a copy first.

The version at the top identifies the current notice. For questions about cookies or browser storage, contact the Usebydev team through Support.`,
};
