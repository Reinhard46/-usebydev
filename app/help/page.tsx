import { ArrowRight } from "lucide-react";
import PublicPage from "../home/public-page";
import { ContactForm } from "../settings/legal-contact";
import styles from "../home/home.module.css";
import { topics } from "./topics";

export const metadata = {
  title: "Help Centre · UseByDev",
  description: "Learn to start a project, preview it on mobile, publish a website, back up your work and contact support.",
};

export default function Help() {
  return <PublicPage>
    <main className={styles.help}>
      <h1>Help Centre</h1>
      <div className={styles.guides}>
        <div className={styles.questions}>
          {topics.map(({ id, title, steps, href, action }, i) =>
            <details key={id} id={id} data-help-topic open={i === 0} suppressHydrationWarning>
              <summary>{title}</summary>
              {steps.length > 1 ? <ol>{steps.map(step => <li key={step}>{step}</li>)}</ol> : <p>{steps[0]}</p>}
              <p className={styles.guideActions}>
                <a href={href}>{action}</a>
                {href.startsWith("/settings/") && <span>Sign-in required</span>}
                {id === "privacy" && <a href="/legal/cookie-policy#cookie-preferences">Cookie preferences</a>}
                {id === "account-help" && <a href="#contact">Contact support</a>}
              </p>
            </details>)}
        </div>
        <nav aria-label="Get started">
          <a href="/#idea">Describe your idea <ArrowRight size={17} /></a>
          <a href="/#templates">Browse templates <ArrowRight size={17} /></a>
          <a href="/#faq">Read the FAQ <ArrowRight size={17} /></a>
          <a href="/legal">Legal documents <ArrowRight size={17} /></a>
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
