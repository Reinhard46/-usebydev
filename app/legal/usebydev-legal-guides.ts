import type { LegalDocumentId } from "../settings/legal-data";

export const usebydevLegalGuides: Partial<Record<LegalDocumentId, string>> = {
  terms: `## 1. About the workspace
Usebydev lets you create and edit projects, preview the result, and publish a website. Open Build to start a project or resume one you’ve saved.

## 2. Access and account settings
Use Account & Security to manage your sign-in details and two-factor authentication. Sessions & sign-ins shows devices with access to your account.

## 3. Project files and backups
The builder saves workspace projects in your current browser. You can export a backup or restore from a backup file through Privacy & Data.

## 4. Publishing and sharing
Preview your project before publishing it. Publishing sends the website files to Usebydev and creates an address you can share. Visitors with that address can open the published website.

## 5. Connected services
When you link a GitHub repository, you can manage the connection from the project. The provider’s own terms govern your use of its service.

## 6. Help with your account or project
Open a ticket in Support if you have a question about an account, project, or the applicable agreement. You can choose a related project when submitting your message.

## 7. Publication and acceptance
Legal & Terms shows the version of a document once it is published. The Terms acceptance control appears when approved Terms are available.`,
  privacy: `## 1. Usebydev and how to reach us
Usebydev provides a workspace for building, previewing, and publishing projects. Use the in-app Support page to contact the Usebydev team about your data. The operator’s legal name and privacy contact are pending confirmation.

## 2. Information used by the workspace
- **Account details** — Your display name, email address, authentication details, and profile settings.
- **Project files** — Projects are saved in your browser. If you publish a website, Usebydev receives the files needed to serve it at its published link.
- **Sign-in and security records** — Device and browser information, IP addresses, session dates, and account activity.
- **Support conversations** — The subject and messages you submit, plus the related project if you select one.
- **Privacy preferences** — Choices you save for profile visibility, training opt-out, and retention. Cookie choices are recorded in your browser.

## 3. What we use information for
Usebydev uses account and project information to provide the workspace, operate sign-in and publishing, protect accounts, and respond to support requests. The approved policy will identify the legal bases for processing where applicable.

## 4. Cookies and browser choices
Usebydev uses essential cookies to keep you signed in and stores your cookie choices in your browser. Open Manage cookies under Privacy & Data to review or change your optional preferences. The Cookie Policy reader describes the available controls.

## 5. Publishing, profiles, and connected services
Your display name can appear in profile search when you choose a public profile. People with a published website link can open that website. If you connect GitHub, the connection allows Usebydev to work with repositories you choose to link. The approved policy will describe which service providers receive account data and for what purposes.

## 6. Where information is processed
The hosting locations and transfer arrangements applicable to account data are pending confirmation. Contact Support with questions about where data is processed.

## 7. Keeping and deleting records
Use Privacy & Data to save preferences for chat history and code snapshots. For a data deletion request, contact Support. The approved policy will specify the retention periods that apply to account, security, and support records.

## 8. Protecting your account
Usebydev provides account protections including two-factor authentication, active session management, sign-in rate limits, and an account audit log. Review your active devices in Sessions & sign-ins.

## 9. Managing and exporting your data
You can update your profile, change cookie preferences, and download a JSON copy of your account records from Privacy & Data. Contact Support for help with access, correction, or deletion requests.

## 10. Raising a privacy concern
To raise a privacy concern with the Usebydev team, open a ticket in Support. The approved policy will provide details of the relevant privacy contact and complaint channels.

## 11. Information about children
Use Support to contact the team if you believe a child has provided personal information through Usebydev. Eligibility and age requirements are pending confirmation.

## 12. Where to find updates
Legal & Terms lists available documents and shows their version when published. This page will display the approved Usebydev Privacy Policy once it is available.`,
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
