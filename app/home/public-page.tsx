"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Brand, Footer, HomePanel, type Panel } from "./footer";
import styles from "./home.module.css";
import { publicFont } from "./public-font";

export default function PublicPage({ children }: { children: ReactNode }) {
  const [panel, setPanel] = useState<Panel>();

  return <div className={`${styles.home} ${styles.publicPage} ${publicFont.variable}`} id="top">
    <header className={styles.publicHeader}>
      <Brand href="/" />
      <a href="/"><ArrowLeft size={17} aria-hidden="true" /> Back to home</a>
    </header>
    {children}
    <Footer show={setPanel} />
    {panel && <HomePanel panel={panel} close={() => setPanel(undefined)} />}
  </div>;
}
