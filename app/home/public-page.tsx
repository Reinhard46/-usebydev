"use client";

import { useLayoutEffect, useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Brand, Footer, HomePanel, type Panel } from "./footer";
import styles from "./home.module.css";
import { publicFont } from "./public-font";

export default function PublicPage({ children }: { children: ReactNode }) {
  const [panel, setPanel] = useState<Panel>();

  useLayoutEffect(() => {
    function followCookieLink() {
      if (location.hash === "#cookie-preferences") setPanel("cookies");
      else setPanel(current => current === "cookies" ? undefined : current);
    }
    followCookieLink();
    window.addEventListener("hashchange", followCookieLink);
    return () => window.removeEventListener("hashchange", followCookieLink);
  }, []);

  function closePanel() {
    if (panel === "cookies" && location.hash === "#cookie-preferences") {
      history.replaceState(history.state, "", location.pathname + location.search);
    }
    setPanel(undefined);
  }

  return <div className={`${styles.home} ${styles.publicPage} ${publicFont.variable}`} id="top">
    <header className={styles.publicHeader}>
      <Brand href="/" />
      <a href="/"><ArrowLeft size={17} aria-hidden="true" /> Back to home</a>
    </header>
    {children}
    <Footer show={setPanel} />
    {panel && <HomePanel panel={panel} close={closePanel} />}
  </div>;
}
