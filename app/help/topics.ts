// Public guides and the workspace's Support panel use the same topic IDs and instructions.
export const topics = [
  {
    id: "start-a-project", title: "Start with an idea",
    steps: [
      "Describe who the project is for and what they should be able to do. Try “Build a pottery shop with a mug gallery, product pages and a shopping bag.”",
      "Choose a target and select Build. Sign in if prompted, review the first preview and ask for one change at a time.",
      "Return to Build and open My projects to continue in this browser. Download a backup before switching devices.",
    ],
    href: "/build", action: "Open Build",
  },
  {
    id: "use-a-template", title: "Use a template or project",
    steps: [
      "On the homepage, open Templates, choose a category and edit the sample idea. Use this idea moves it into the main box. Add to my idea keeps both descriptions.",
      "To start from a project in the gallery, open its preview and choose Use this project.",
    ],
    href: "/#templates", action: "Browse templates",
  },
  {
    id: "preview-on-a-phone", title: "Preview on a phone",
    steps: [
      "In the project editor, choose Mobile to check the layout at a smaller width. Look for clipped text and buttons that are hard to tap.",
      "To check a published website on your own phone, open Website QR code and scan it with the phone’s camera. Test the menu and forms in portrait and landscape.",
    ],
    href: "/build", action: "Open Build",
  },
  {
    id: "publish-a-website", title: "Publish and share a website",
    steps: [
      "Open the project in Build. Review the desktop and mobile previews, check links and remove private content.",
      "Check App hosting for the website address. A deployment preference alone does not set up hosting. If publishing is unavailable, check with the workspace owner.",
      "Use the project’s publish controls and open the published address in a private window. Anyone with access to that address can see the published files. Publish again to share later edits.",
    ],
    href: "/build", action: "Open Build",
  },
  {
    id: "native-apps", title: "Plan and test a native app",
    steps: [
      "Choose Native app, iOS or Android in your brief. Describe the main screens, gestures and any device features you need, such as a camera.",
      "Use Mobile preview to check the flow. The preview runs in a browser. An installable app requires a separate native build and testing on a device.",
      "For release, configure signing in your native development tools and follow the store submission process for your platform.",
    ],
    href: "/settings/deployment#mobile-credentials-title", action: "View release requirements",
  },
  {
    id: "project-domains", title: "Manage a website address",
    steps: [
      "Open the project, choose App hosting, then Domains. Check which address belongs to the published site.",
      "For example, www.example.com and example.com are different addresses. Check the exact spelling and any setup instructions shown for your host.",
      "If the address fails, check whether the original published link opens. If it does, review the domain setup. If neither works, check the publish status and contact support.",
    ],
    href: "/build", action: "Open Build",
  },
  {
    id: "restore-a-backup", title: "Back up or restore your work",
    steps: [
      "Projects are saved in this browser. Open Project backups and choose Download backup before clearing site data or moving to another device. Keep the file private.",
      "On the destination device, sign in, choose Restore backup and select your saved file. Check My projects before removing the original.",
    ],
    href: "/settings/privacy#project-backups", action: "Open project backups",
  },
  {
    id: "source-control", title: "Link a GitHub repository",
    steps: [
      "Open Source Control, select a project, then choose Link repository. Paste its GitHub URL or browse repositories if connected. Save the link. Saving a link does not upload or sync files.",
      "Open the project, review your files in Code and choose GitHub. Connect GitHub if prompted, then select Push latest files. Check the target branch and files before choosing Confirm push.",
      "For a manual upload, choose Upload files in the project’s GitHub panel and follow the website ZIP instructions.",
    ],
    href: "/settings/source-control", action: "Open Source Control",
  },
  {
    id: "team", title: "Work with a teammate",
    steps: [
      "In a website project, review the saved files in Code. Open Team, enter the email for an existing UseByDev account and choose Share a copy. Both people can see each other’s email and the shared files.",
      "Your teammate opens Shared projects and chooses Open a copy. Each person edits a separate copy. Use Submit revision to share saved changes. Email invitations are unavailable during preview.",
    ],
    href: "/settings/team", action: "Open Team",
  },
  {
    id: "knowledge", title: "Add knowledge to your workspace",
    steps: ["Save notes about your audience, design rules or preferred tone. Enabled notes guide new plans and project chat. Earlier plans keep their original wording."],
    href: "/settings/knowledge", action: "Open Knowledge",
  },
  {
    id: "skills", title: "Manage project skills",
    steps: ["Open Skills, choose a project and add instructions for a task you repeat. Check that the skill is enabled for the right project."],
    href: "/settings/skills", action: "Open Skills",
  },
  {
    id: "build-defaults", title: "Choose build defaults",
    steps: ["Set the backend and quality preferences for new projects in this browser. For example, choose Node.js before starting your next website. Open an existing project to change its own settings for future plans."],
    href: "/settings/stacks", action: "Open Build Defaults",
  },
  {
    id: "account-help", title: "Get help with your account",
    steps: ["Use Profile to review your account details. If you can’t sign in, choose Forgot password to see available recovery options. You can also contact support below without signing in."],
    href: "/settings/profile", action: "Open Profile",
  },
  {
    id: "account-security", title: "Review account security",
    steps: ["Open Account & Security to review sign-in options. Check Sessions & sign-ins for active devices. Never share passwords or verification codes with support."],
    href: "/settings/security", action: "Open Account & Security",
  },
  {
    id: "privacy", title: "Manage privacy and data",
    steps: ["Open Privacy & Data to review account preferences, request a data export or manage project backups. You can change cookie preferences on this device without signing in."],
    href: "/settings/privacy", action: "Open Privacy & Data",
  },
  {
    id: "billing", title: "Check your plan and usage",
    steps: ["The preview uses the Free plan. No card is needed. Review workspace usage and plan information in Billing & Usage. Payments, paid upgrades and billing alerts are unavailable during preview."],
    href: "/settings/billing", action: "Open Billing & Usage",
  },
] as const;
