import { ArrowRight } from "lucide-react";
import PublicPage from "../home/public-page";
import { ContactForm } from "../settings/legal-contact";
import styles from "../home/home.module.css";

export const metadata = {
  title: "Help Centre · UseByDev",
  description: "Learn to start a project, preview it on mobile, publish a website, back up your work and contact support.",
};

const guides = [
  ["Start with an idea", "Describe what you want to build and who will use it. Include the pages and features you need. For example, try “Build a pottery shop with a gallery of mugs, product pages and a shopping bag.” Select Build and sign in to continue."],
  ["Use a template or project", "Open Templates, choose a category and edit the sample idea. Select Use this idea to move it to the main box. If you’ve already typed something, Add to my idea keeps both. To use a showcase project, open its preview and choose Use this project."],
  ["Preview on a phone", "In the project editor, select Mobile to check the smaller layout. After publishing a website, open Website QR code and scan it with your phone’s camera. A web preview is separate from a native iOS or Android release."],
  ["Publish and share a website", "Review the text, images and links in your preview. Remove anything private, then use the project’s publish controls. Anyone with the published link can open it. To share changes, edit your draft and publish again."],
  ["Back up or restore your work", "Your workspace projects are stored in this browser. Before changing devices or clearing site data, open Settings, then Privacy & Data. Under Project backups, export your project to a file. Use the import option there to restore it."],
  ["Get help with your account", "Choose Forgot password on the sign-in form for the available recovery options. During private preview, ask the person who invited you for help with access. Never share your password or verification codes."],
] as const;

export default function Help() {
  return <PublicPage>
    <main className={styles.help}>
      <h1>Help Centre</h1>
      <div className={styles.guides}>
        <div className={styles.questions}>
          {guides.map(([title, answer], i) =>
            <details key={title} id={title === "Get help with your account" ? "account-help" : undefined}
              open={i === 0} suppressHydrationWarning><summary>{title}</summary><p>{answer}</p></details>)}
        </div>
        <nav aria-label="Get started">
          <a href="/#idea">Describe your idea <ArrowRight size={17} /></a>
          <a href="/#templates">Browse templates <ArrowRight size={17} /></a>
          <a href="/#faq">Read the FAQ <ArrowRight size={17} /></a>
          <a href="#contact">Contact support <ArrowRight size={17} /></a>
        </nav>
      </div>
      <section className={styles.helpContact} id="contact">
        <h2>Contact support</h2>
        <ContactForm publicForm />
      </section>
    </main>
  </PublicPage>;
}
