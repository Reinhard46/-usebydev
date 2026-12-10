import type { LegalDocumentId } from "../settings/legal-data";

export const usebydevDataGuides: Partial<Record<LegalDocumentId, string>> = {
  privacy: `## Account and profile
Usebydev uses your name and email address for your account. Your profile is private by default. If you make it public in Privacy & Data, your account display name can appear in public profile searches.

## Projects and publishing
The builder saves workspace projects in this browser. Use Project backups to export or restore them. Publishing a website makes it available from its published link.

## Sign-in and account activity
Sessions & sign-ins shows active devices. Audit log shows recorded account activity. Both are available from Settings.

## Privacy preferences
Use Privacy & Data to record your AI training and data retention preferences. You can contact Support to ask how these preferences apply or to request data deletion.

## Export and support
Privacy & Data lets you download a JSON copy of your account records, including settings, activity, and support conversations. Open Support to ask a question or follow up on a data request.`,
  cookies: `## Essential storage
Usebydev uses essential cookies for account sign-in. The workspace also saves your cookie preferences in this browser so you can review them later.

## Optional preferences
Functional, Analytics, and Marketing choices are available under Manage cookies. Usebydev records the choices in this browser. No analytics or marketing trackers are currently connected.

## Change your choices
From Privacy & Data, open Manage cookies. Choose Accept all, Reject non-essential, or set each switch and click Save preferences. The panel also displays your Do not sell or share preference and applies the browser’s Global Privacy Control signal when it is available.`,
};
