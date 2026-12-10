import type { LegalDocumentId } from "../settings/legal-data";

export const usebydevLegalGuides: Partial<Record<LegalDocumentId, string>> = {
  terms: `## Your workspace
Usebydev gives you a workspace to plan, build, and preview projects. Open Build to create a project or reopen an existing one.

## Projects and publishing
Workspace projects are saved in this browser. Use Project backups in Privacy & Data to export or restore projects. A published website can be opened by someone with its published link.

## Your account and support
Manage your sign-in and sessions in Settings. Use Support to contact the Usebydev team for the applicable Terms of Service or questions about your account.`,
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
  dpa: `## Account records and project files
Usebydev stores account settings and support conversations for signed-in users. The builder saves workspace projects in the current browser. Publishing a website sends its published content to Usebydev so it can be served at the published link.

## Data requests
Use Privacy & Data to export your account records and make a project backup. For deletion requests or a copy of the applicable Data Processing Addendum, contact Support.`,
  subprocessors: `## Hosting
Usebydev runs on Vultr infrastructure.

## Optional source control
The GitHub connector lets you link a repository to a project when you choose to connect it. You can manage that connection from the project’s GitHub menu.

## Subprocessor details
Contact Support for the applicable subprocessor list and details about the services used for your workspace.`,
};
