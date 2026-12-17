"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowRight, CalendarDays, CarFront, LayoutGrid } from "lucide-react";
import salonPhoto from "../../../public/salon-preview.webp";
import "../../../public/website/site.css";
import { siteDescription, siteSections, siteTitle } from "../site-content";
import type { SiteContent } from "../site-content";

const vehicleSamples = ["Coastal Touring", "Summit AWD", "City Hybrid"];
const salonServices = [
  { name: "Haircut and finish", description: "A consultation, cut, and blow-dry.", duration: "60 min" },
  { name: "Colour consultation", description: "Talk through shades and maintenance with a stylist.", duration: "30 min" },
  { name: "Styling appointment", description: "A blow-dry and styling for everyday or an event.", duration: "45 min" },
];
const appointmentServices = ["Introductory appointment", "Extended appointment", "Follow-up appointment"];
const sampleTimes = ["10:00", "12:30", "15:00"];

export default function ProjectPreview({ site, mobile = false, standalone = false, thumbnail = false, onNavigate }: { site: SiteContent; mobile?: boolean; standalone?: boolean; thumbnail?: boolean; onNavigate?: (section: string) => void }) {
  const salon = site.template === "salon";
  const type = salon ? "booking" : site.template;
  const vehicles = type === "vehicles";
  const booking = type === "booking";
  const legacyExample = !site.title && (vehicles || booking);
  const Icon = vehicles ? CarFront : booking ? CalendarDays : LayoutGrid;
  const top = useRef<HTMLElement>(null);
  const content = useRef<HTMLElement>(null);
  const [choice, setChoice] = useState("");
  const [time, setTime] = useState("");
  const Action = thumbnail ? "span" : "button";
  const Heading = thumbnail ? "span" : standalone ? "h1" : "h2";
  const SectionHeading = standalone ? "h2" : "h3";
  const title = siteTitle(site);
  const heading = legacyExample ? (vehicles ? "Find a car that fits your life." : salon ? "Make time for your next look." : "Book a time that works for you.") : title;
  const summary = siteDescription(site);
  const action = vehicles ? "Browse collection" : booking ? "View services" : "View project outline";
  const items = legacyExample ? (vehicles ? vehicleSamples : appointmentServices) : site.outline ?? [];
  const section = siteSections(site)[2];

  useEffect(() => {
    if (!standalone) return;
    const anchor = window.location.hash.slice(1);
    if (anchor === "intro" || anchor === section.id) document.getElementById(anchor)?.scrollIntoView();
  }, [section.id, standalone]);

  function showContent() {
    content.current?.scrollIntoView({ block: "start" });
    content.current?.focus({ preventScroll: true });
    onNavigate?.(section.id);
  }

  function chooseService(service: string) {
    if (choice === service) return;
    setChoice(service);
    setTime("");
  }

  const actionProps = thumbnail ? { className: "preview-site-action" }
    : { type: "button" as const, "data-website-jump": section.id, onClick: showContent };
  const cover = <>
    <header className="preview-site-header" data-select-label="Site header">
      <div className="preview-site-brand"><span><Icon size={19} aria-hidden="true" /></span><strong>{title}</strong></div>
      <Action {...actionProps}>{vehicles ? "Collection" : booking ? "Services" : "Overview"}<ArrowDown size={14} aria-hidden="true" /></Action>
    </header>
    <section id={thumbnail ? undefined : "intro"} className="preview-site-hero" data-select-label="Introduction section">
      <div className="preview-site-hero-copy">
        <Heading className="preview-site-heading">{heading}</Heading>
        <p>{summary}</p>
        <Action {...actionProps}>{action}<ArrowRight size={17} aria-hidden="true" /></Action>
      </div>
      {salon ? <div className="preview-site-photo">
        <Image src={salonPhoto} alt="Caramel styling chairs in front of arched mirrors at the salon" fill sizes={thumbnail ? "180px" : "(max-width: 760px) 92vw, 47vw"} loading={thumbnail ? "lazy" : "eager"} />
      </div> : !vehicles && <div className="preview-site-feature" aria-hidden="true">
        <Icon size={28} />
        <strong>{booking ? "Appointments" : "Project overview"}</strong>
        {items.slice(0, 3).map((item, i) => <span key={i}>{item}</span>)}
      </div>}
    </section>
  </>;

  // Cards are already links. Keep the masthead and introduction inert and omit the rest.
  if (thumbnail) return <div className="project-demo-site" data-demo={type} data-salon={salon}>{cover}</div>;

  return <article id="website-top" ref={top} className="project-demo-site" data-demo={type} data-salon={salon} data-device={mobile ? "mobile" : "desktop"} aria-label="Interactive project preview" tabIndex={-1}>
    {cover}
    <section id={section.id} ref={content} className="preview-site-content" data-select-label={`${section.name} section`} tabIndex={-1}>
      <SectionHeading className="preview-site-section-title">{vehicles ? "Collection" : booking ? "Services" : "Project outline"}</SectionHeading>
      {!legacyExample && (vehicles || booking) ? <p className="preview-site-empty">{vehicles ? "No listings yet." : "No services listed yet."}</p>
        : salon ? <div className="preview-salon-services">
        {salonServices.map((service) => <button key={service.name} type="button" data-website-choice={service.name} aria-pressed={choice === service.name} onClick={() => chooseService(service.name)}>
          <strong>{service.name}</strong><span>{service.description}</span><small>{service.duration}<ArrowRight size={15} aria-hidden="true" /></small>
        </button>)}
      </div> : vehicles || booking ? <div className="preview-site-cards">
        {items.map((item) => <button key={item} type="button" data-website-choice={item} aria-pressed={choice === item} onClick={() => chooseService(item)}><Icon size={19} aria-hidden="true" />{item}<ArrowRight size={16} aria-hidden="true" /></button>)}
      </div> : <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>}
      {legacyExample && booking && <fieldset className="preview-booking-panel" hidden={!choice}>
        <legend>Choose a sample time</legend>
        <div className="preview-booking-times">{sampleTimes.map((slot) => <button key={slot} type="button" data-website-time={slot} aria-pressed={time === slot} onClick={() => setTime(slot)}>{slot}</button>)}</div>
        <p className="preview-site-selection" role="status">{time ? `Demo selection · ${choice} at ${time}` : choice ? `${choice} · sample availability` : ""}</p>
      </fieldset>}
      {legacyExample && vehicles && <p className="preview-site-selection" role="status" hidden={!choice}>{choice ? `${choice} selected.` : ""}</p>}
    </section>
    {standalone && <footer className="preview-site-footer">
      <strong>{title}</strong>
      <button type="button" data-website-jump="website-top" onClick={() => { top.current?.scrollIntoView({ block: "start" }); top.current?.focus({ preventScroll: true }); }}>Back to top</button>
    </footer>}
  </article>;
}
