import { ArrowRight } from "lucide-react";
import PublicPage from "../home/public-page";
import styles from "../home/home.module.css";

export const metadata = {
  title: "About UseByDev",
  description: "How UseByDev helps you turn an idea into a website or app preview with AI.",
};

export default function About() {
  return <PublicPage>
    <main className={styles.about}>
      <p>About UseByDev</p>
      <h1>From an idea to <br />a working <em>preview.</em></h1>
      <p>UseByDev helps small businesses, designers and first-time builders create websites and apps with AI.</p>
      <p>Our goal is to help you see and test your idea early. Start with your own words or a template, refine the design, then share a web preview when you’re ready.</p>
      <div>
        <a href="/#how-it-works" className={styles.primary}>How it works <ArrowRight size={18} /></a>
        <a href="/#projects" className={styles.textLink}>Explore projects <ArrowRight size={18} /></a>
      </div>
    </main>
  </PublicPage>;
}
